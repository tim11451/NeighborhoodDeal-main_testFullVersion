import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { fetchOrganizerOrder, updateOrganizerOrderStatus } from '../../api/organizer';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  formatDate,
  formatPrice,
} from '../../utils/format';

const ORDER_ACTIONS = {
  PENDING_PAYMENT: [{ status: 'CANCELLED', label: 'Cancel', danger: true }],
  PAID: [
    { status: 'READY', label: 'Ready' },
    { status: 'CANCELLED', label: 'Cancel', danger: true },
  ],
  READY: [
    { status: 'COMPLETED', label: 'Complete' },
    { status: 'CANCELLED', label: 'Cancel', danger: true },
  ],
};

export default function OrganizerOrderDetailPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    fetchOrganizerOrder(id)
      .then(setOrder)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleStatusChange = async (status) => {
    if (status === 'CANCELLED') {
      const paid = order.status === 'PAID' || order.status === 'READY';
      const message = paid
        ? `Cancel order #${order.id}? The payment will be refunded.`
        : `Cancel order #${order.id}?`;
      if (!window.confirm(message)) {
        return;
      }
    }
    setError('');
    setUpdating(true);
    try {
      const updated = await updateOrganizerOrderStatus(order.id, status);
      setOrder((prev) => ({ ...prev, ...(updated ?? {}) }));
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <section className="content">
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading order</h2>
          <p>Fetching order details.</p>
        </div>
      </section>
    );
  }

  if (!order) {
    return (
      <section className="content">
        <Link to="/organizer/orders" className="back">
          ← Back to orders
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
      <Link to="/organizer/orders" className="back">
        ← Back to orders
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
            </div>
            <p>
              Buyer {order.buyer_name ?? '-'} ·{' '}
              <Link className="order-group-link" to={`/groups/${order.group_id}`}>
                {order.group_title}
              </Link>
            </p>
          </div>
          <div className="order-card-side">
            <strong>{formatPrice(order.total_amount)}</strong>
            {order.refund_amount > 0 && (
              <small className="order-refund">{formatPrice(order.refund_amount)} refunded</small>
            )}
            <div className="orders-actions">
              {(ORDER_ACTIONS[order.status] ?? []).map((action) => (
                <button
                  key={action.status}
                  type="button"
                  className={action.danger ? 'danger' : ''}
                  disabled={updating}
                  onClick={() => handleStatusChange(action.status)}
                >
                  {action.label}
                </button>
              ))}
              <Link className="order-view-link" to={`/messages/${order.user_id}?order=${order.id}`}>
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
                None of the items in this group buy reached its minimum quantity in time, so this
                order was refunded automatically.
              </p>
            )}
            {order.status === 'CANCELLED' && order.refund_amount > 0 && (
              <p className="orders-meta">
                This order was cancelled and its payment was refunded.
              </p>
            )}
            {order.status !== 'REFUNDED' && order.status !== 'CANCELLED' && order.refund_amount > 0 && (
              <p className="orders-meta">
                {formatPrice(order.refund_amount)} was refunded for items that did not form.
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