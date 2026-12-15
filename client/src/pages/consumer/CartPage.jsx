import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchCart, removeCartItem, updateCartItem } from '../../api/cart';
import { createOrders } from '../../api/orders';
import CartItemRow from '../../components/cart/CartItemRow';
import { GROUP_STATUS_LABELS, formatPrice } from '../../utils/format';

export default function CartPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadCart = () =>
    fetchCart()
      .then(setItems)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

  useEffect(() => {
    loadCart();
  }, []);

  const groups = useMemo(() => {
    const map = new Map();
    items.forEach((item) => {
      const group = item.group ?? { id: item.group_id, title: 'Group buy', status: 'OPEN' };
      if (!map.has(group.id)) {
        map.set(group.id, { group, items: [] });
      }
      map.get(group.id).items.push(item);
    });
    return [...map.values()];
  }, [items]);

  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const total = items.reduce((sum, item) => sum + (item.item?.price ?? item.price ?? 0) * item.quantity, 0);

  const handleQuantityChange = async (id, quantity) => {
    if (quantity < 1) return;
    try {
      await updateCartItem(id, { quantity });
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, quantity } : item)));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemove = async (id) => {
    try {
      await removeCartItem(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const placeOrders = async () => {
    const openGroups = groups.filter(({ group }) => group.status === 'OPEN');
    if (openGroups.length === 0) {
      setError('Your cart only contains items from closed group buys.');
      return;
    }
    if (openGroups.length !== groups.length) {
      setError('Remove items from closed group buys before placing an order.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const created = await createOrders({ group_ids: openGroups.map(({ group }) => group.id) });
      navigate('/checkout', { state: { orderIds: created.map((order) => order.id) } });
    } catch (err) {
      setError(err.message);
      await loadCart();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="content cart-page">
      <div className="section-title">
        <div>
          <p>Review your order</p>
          <h1>Cart</h1>
        </div>
        {items.length > 0 && <span>{count} items</span>}
      </div>

      {loading ? (
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading your cart</h2>
          <p>Fetching the items you picked.</p>
        </div>
      ) : items.length === 0 ? (
        <div className="empty">
          <div className="empty-mark cart-mark" aria-hidden="true" />
          <h2>Your cart is empty</h2>
          <p>Find something good in the open group buys.</p>
          <Link to="/">Browse group buys</Link>
        </div>
      ) : (
        <>
          {groups.map(({ group, items: groupItems }) => (
            <article className="cart-group" key={group.id}>
              <div className="cart-group-head">
                <div>
                  <span className="pill">{group.title}</span>
                  <p>
                    {groupItems.reduce((sum, item) => sum + item.quantity, 0)} items ·{' '}
                    {GROUP_STATUS_LABELS[group.status] ?? group.status}
                  </p>
                </div>
              </div>
              {groupItems.map((item) => (
                <CartItemRow
                  key={item.id}
                  item={item}
                  onQuantityChange={handleQuantityChange}
                  onRemove={handleRemove}
                />
              ))}
            </article>
          ))}
          {error && <p className="form-error">{error}</p>}
          <div className="checkout-bar">
            <span>{count} items</span>
            <strong>{formatPrice(total)}</strong>
            <button type="button" onClick={placeOrders} disabled={busy}>
              {busy ? 'Placing…' : 'Place order'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
