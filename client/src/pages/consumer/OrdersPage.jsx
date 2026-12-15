import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { cancelOrder, fetchOrders, payOrder } from '../../api/orders';
import { ORDER_STATUS_LABELS, ORDER_STATUS_TONES, formatDate, formatPrice } from '../../utils/format';

const PAGE_SIZE = 10;

const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING_PAYMENT', label: 'Pending payment' },
  { value: 'PAID', label: 'Paid' },
  { value: 'READY', label: 'Ready' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'REFUNDED', label: 'Refunded' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function OrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payingId, setPayingId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);

  const load = useCallback(() => {
    setError('');
    return fetchOrders({
      status: filter === 'ALL' ? undefined : filter,
      search: query.trim() || undefined,
      page,
    })
      .then((data) => {
        setOrders(data.items);
        setTotal(data.total);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [filter, query, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePay = async (id) => {
    setError('');
    setPayingId(id);
    try {
      await payOrder(id);
      await load();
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
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = filter !== 'ALL' || query.trim() !== '';

  const submitSearch = (event) => {
    event.preventDefault();
    setQuery(input.trim());
    setPage(1);
  };

  const resetFilters = () => {
    setInput('');
    setQuery('');
    setFilter('ALL');
    setPage(1);
  };

  return (
    <section className="content orders-page">
      <div className="section-title">
        <div>
          <p>Purchase history</p>
          <h1>My orders</h1>
        </div>
        {!loading && !error && <span>{total} orders</span>}
      </div>

      {!loading && !error && (
        <>
          <form className="list-search" onSubmit={submitSearch}>
            <span className="search-icon" aria-hidden="true" />
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Search by order # or group name"
            />
            <button type="submit">Search</button>
          </form>
          <div className="order-filter">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={filter === option.value ? 'selected' : ''}
                onClick={() => {
                  setFilter(option.value);
                  setPage(1);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        </>
      )}

      {loading ? (
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading your orders</h2>
          <p>Fetching your purchase history.</p>
        </div>
      ) : error ? (
        <div className="empty">
          <div className="empty-mark error-mark" aria-hidden="true" />
          <h2>Could not load your orders</h2>
          <p>{error}</p>
        </div>
      ) : orders.length === 0 ? (
        hasFilters ? (
          <div className="empty">
            <div className="empty-mark search-mark" aria-hidden="true" />
            <h2>No orders found</h2>
            <p>Try a different keyword or status.</p>
            <button type="button" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        ) : (
          <div className="empty">
            <div className="empty-mark order-mark" aria-hidden="true" />
            <h2>No orders yet</h2>
            <p>Pick some items and place an order to see it here.</p>
            <Link to="/">Browse group buys</Link>
          </div>
        )
      ) : (
        <>
          {orders.map((order) => {
            const count = (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0);
            return (
              <article
                className="cart-group order-card is-clickable"
                key={order.id}
                onClick={() => navigate(`/orders/${order.id}`)}
              >
                <div className="cart-group-head">
                  <div>
                    <div className="order-head-row">
                      <span className="order-id">Order #{order.id}</span>
                      <span className={`order-badge ${ORDER_STATUS_TONES[order.status] ?? 'muted'}`}>
                        {ORDER_STATUS_LABELS[order.status] ?? order.status}
                      </span>
                      {order.group_deadline && (
                        <span className="order-deadline">Closes {formatDate(order.group_deadline)}</span>
                      )}
                    </div>
                    <p>
                      <Link className="order-group-link" to={`/groups/${order.group_id}`} onClick={(e) => e.stopPropagation()}>
                        {order.group_title}
                      </Link>
                      {order.pickup_address ? ` · Pickup: ${order.pickup_address}` : ''}
                    </p>
                  </div>
                  <div className="order-amount">
                    <strong>{formatPrice(order.total_amount)}</strong>
                    {order.refund_amount > 0 && (
                      <small className="order-refund">
                        {formatPrice(order.refund_amount)} refunded
                      </small>
                    )}
                  </div>
                </div>
                <div className="orders-body">
                  <p className="orders-meta">
                    Placed {formatDate(order.created_at)} · {count} items
                  </p>
                  <div className="orders-actions">
                    {order.status === 'PENDING_PAYMENT' && (
                      <>
                        <button
                          type="button"
                          className="pay-now"
                          disabled={payingId === order.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePay(order.id);
                          }}
                        >
                          {payingId === order.id ? 'Paying…' : 'Pay'}
                        </button>
                        <button
                          type="button"
                          className="danger"
                          disabled={cancellingId === order.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCancel(order.id);
                          }}
                        >
                          {cancellingId === order.id ? 'Cancelling…' : 'Cancel'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
          {totalPages > 1 && (
            <div className="pager">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ← Prev
              </button>
              <span>
                Page {page} / {totalPages}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}