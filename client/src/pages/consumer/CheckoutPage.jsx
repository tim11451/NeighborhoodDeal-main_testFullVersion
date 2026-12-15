import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cancelOrder, fetchOrders, payOrder } from '../../api/orders';
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, formatPrice } from '../../utils/format';

export default function CheckoutPage() {
  const { state } = useLocation();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payingId, setPayingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  useEffect(() => {
    const orderIds = state?.orderIds;
    fetchOrders({ status: 'PENDING_PAYMENT' })
      .then((data) => {
        const unpaid = data.items;
        setOrders(orderIds ? unpaid.filter((order) => orderIds.includes(order.id)) : unpaid);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [state]);

  const handlePay = async (id) => {
    setError('');
    setPayingId(id);
    try {
      const updated = await payOrder(id);
      setOrders((prev) =>
        prev.map((order) => (order.id === id ? { ...order, ...(updated ?? {}), status: 'PAID' } : order))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setPayingId(null);
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm(`Cancel order #${id}?`)) {
      return;
    }
    setError('');
    setCancellingId(id);
    try {
      await cancelOrder(id);
      setOrders((prev) => prev.filter((order) => order.id !== id));
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const unpaidCount = orders.filter((order) => order.status === 'PENDING_PAYMENT').length;

  return (
    <section className="content orders-page">
      <div className="section-title">
        <div>
          <p>Order placed</p>
          <h1>Checkout</h1>
        </div>
        {unpaidCount > 0 && <span>{unpaidCount} to pay</span>}
      </div>

      {loading ? (
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Preparing your payment</h2>
          <p>Fetching the orders you just placed.</p>
        </div>
      ) : error && orders.length === 0 ? (
        <div className="empty">
          <div className="empty-mark error-mark" aria-hidden="true" />
          <h2>Could not load your payment</h2>
          <p>{error}</p>
          <Link to="/orders">Go to my orders</Link>
        </div>
      ) : orders.length === 0 ? (
        <div className="empty">
          <div className="empty-mark order-mark" aria-hidden="true" />
          <h2>Nothing to pay</h2>
          <p>All of your orders are already settled.</p>
          <Link to="/orders">View my orders</Link>
        </div>
      ) : (
        <>
          {error && <p className="form-error">{error}</p>}
          {orders.map((order) => {
            const orderItems = order.items ?? [];
            const count = orderItems.reduce((sum, item) => sum + item.quantity, 0);
            return (
              <article className="cart-group order-card" key={order.id}>
                <div className="cart-group-head">
                  <div>
                    <span className={`order-badge ${ORDER_STATUS_TONES[order.status] ?? 'muted'}`}>
                      {ORDER_STATUS_LABELS[order.status] ?? order.status}
                    </span>
                    <p>
                      {order.group_title} · Order #{order.id}
                    </p>
                  </div>
                  <strong>{formatPrice(order.total_amount)}</strong>
                </div>
                <div className="orders-body">
                  <div className="orders-info">
                    <p className="orders-meta">{count} items</p>
                    {orderItems.length > 0 && (
                      <ul className="orders-items">
                        {orderItems.map((item) => (
                          <li key={item.id}>
                            {item.image_url ? (
                              <img className="order-item-image" src={item.image_url} alt="" />
                            ) : (
                              <span className="order-item-image is-empty" aria-hidden="true">
                                {item.name.slice(0, 1).toUpperCase()}
                              </span>
                            )}
                            <span>
                              {item.quantity}× {item.name}
                              {item.specification ? ` (${item.specification})` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {order.status === 'PENDING_PAYMENT' && (
                    <div className="orders-actions">
                      <button
                        type="button"
                        className="pay-now"
                        disabled={payingId === order.id || cancellingId === order.id}
                        onClick={() => handlePay(order.id)}
                      >
                        {payingId === order.id ? 'Paying…' : 'Pay'}
                      </button>
                      <button
                        type="button"
                        className="danger"
                        disabled={payingId === order.id || cancellingId === order.id}
                        onClick={() => handleCancel(order.id)}
                      >
                        {cancellingId === order.id ? 'Cancelling…' : 'Cancel'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
          {unpaidCount === 0 && (
            <div className="empty">
              <div className="empty-mark order-mark" aria-hidden="true" />
              <h2>Payment complete</h2>
              <p>Your orders are paid. The organizer will prepare them for pickup.</p>
              <Link to="/orders">View my orders</Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}