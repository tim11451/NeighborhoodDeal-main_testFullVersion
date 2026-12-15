import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { cancelOrder, fetchOrder, payOrder } from '../../api/orders';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  formatDate,
  formatPrice,
} from '../../utils/format';

export default function OrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    fetchOrder(id)
      .then(setOrder)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handlePay = async () => {
    setError('');
    setPaying(true);
    try {
      const updated = await payOrder(order.id);
      setOrder((prev) => ({ ...prev, ...(updated ?? {}), status: 'PAID' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setPaying(false);
    }
  };

  const handleCancel = async () => {
    if (!window.confirm(`Cancel order #${order.id}?`)) {
      return;
    }
    setError('');
    setCancelling(true);
    try {
      const updated = await cancelOrder(order.id);
      setOrder((prev) => ({ ...prev, ...(updated ?? {}), status: 'CANCELLED' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <section className="content">
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading order</h2>
          <p>Fetching your order details.</p>
        </div>
      </section>
    );
  }

  if (!order) {
    return (
      <section className="content">
        <Link to="/orders" className="back">
          ← Back to my orders
        </Link>
        <div className="empty">
          <div className="empty-mark error-mark" aria-hidden="true" />
          <h2>Could not load this order</h2>
          <p>{error || 'Order not found'}</p>
        </div>
      </section>
    );
  }

  const items = order.items ?? [];
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <section className="content orders-page">
      <Link to="/orders" className="back">
        ← Back to my orders
      </Link>
      {error && <p className="form-error">{error}</p>}
      <article className="cart-group order-card">
        <div className="cart-group-head">
          <div>
            <div className="order-head-row">
              <b className="order-id">Order #{order.id}</b>
              <span className={`order-badge ${ORDER_STATUS_TONES[order.status] ?? 'muted'}`}>
                {ORDER_STATUS_LABELS[order.status] ?? order.status}
              </span>
              {order.group_deadline && (
                <span className="order-deadline">Closes {formatDate(order.group_deadline)}</span>
              )}
            </div>
            <p>
              <Link className="order-group-link" to={`/groups/${order.group_id}`}>
                {order.group_title}
              </Link>
              {order.pickup_address ? ` · Pickup: ${order.pickup_address}` : ''}
            </p>
          </div>
          <div className="order-card-side">
            <strong>{formatPrice(order.total_amount)}</strong>
            {order.refund_amount > 0 && (
              <small className="order-refund">{formatPrice(order.refund_amount)} refunded</small>
            )}
            <div className="orders-actions">
              {order.status === 'PENDING_PAYMENT' && (
                <>
                  <button
                    type="button"
                    className="pay-now"
                    disabled={paying || cancelling}
                    onClick={handlePay}
                  >
                    {paying ? 'Paying…' : 'Pay'}
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={paying || cancelling}
                    onClick={handleCancel}
                  >
                    {cancelling ? 'Cancelling…' : 'Cancel'}
                  </button>
                </>
              )}
              <Link className="order-view-link" to={`/messages/${order.organizer_id}?order=${order.id}`}>
                Message
              </Link>
            </div>
          </div>
        </div>
        <div className="orders-body">
          <div className="orders-info">
            <p className="orders-meta">
              Placed {formatDate(order.created_at)} · {count} items
            </p>
            {order.status === 'REFUNDED' && (
              <p className="orders-meta">
                This group buy didn't achieve its minimum quantity in time, and your
                payment was refunded.
              </p>
            )}
            {order.status === 'CANCELLED' && order.refund_amount > 0 && (
              <p className="orders-meta">
                This order was cancelled by the organizer and your payment was refunded.
              </p>
            )}
            {order.status !== 'REFUNDED' && order.status !== 'CANCELLED' && order.refund_amount > 0 && (
              <p className="orders-meta">
                {formatPrice(order.refund_amount)} was refunded for items that didn't achieve the minimum quantity.
              </p>
            )}
            {items.length > 0 && (
              <ul className="orders-items">
                {items.map((item) => (
                  <li key={item.id}>
                    {item.image_url ? (
                      <img className="order-item-image" src={item.image_url} alt="" />
                    ) : (
                      <span className="order-item-image is-empty" aria-hidden="true">
                        {item.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span>{item.quantity}× {item.name}</span>
                    <span className="order-line-price">
                      {formatPrice(item.price)}
                      {item.specification ? ` / ${item.specification}` : ''}
                    </span>
                    {item.refunded ? <span className="order-line-refund">Refunded</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </article>
    </section>
  );
}