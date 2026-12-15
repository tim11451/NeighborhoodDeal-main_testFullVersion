import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchOrganizerOrders, updateOrganizerOrderStatus } from '../../api/organizer';
import { ORDER_STATUS_LABELS, formatDate, formatPrice } from '../../utils/format';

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

export default function OrganizerOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const load = useCallback(
    () =>
      fetchOrganizerOrders({
        status: filter === 'ALL' ? undefined : filter,
        search: query.trim() || undefined,
        page,
      })
        .then((data) => {
          setOrders(data.items);
          setTotal(data.total);
        })
        .catch((err) => setLoadError(err.message))
        .finally(() => setLoading(false)),
    [filter, query, page]
  );

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusChange = async (order, status) => {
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
    setUpdatingId(order.id);
    try {
      await updateOrganizerOrderStatus(order.id, status);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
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
    <section className="content organizer-page">
      <div className="section-title">
        <div>
          <p>Organizer workspace</p>
          <h1>Orders</h1>
        </div>
        {!loading && !loadError && <span>{total} orders</span>}
      </div>

      {!loading && !loadError && (
        <>
          <form className="list-search" onSubmit={submitSearch}>
            <span className="search-icon" aria-hidden="true" />
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Search by order # or buyer name"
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
          <h2>Loading orders</h2>
          <p>Fetching orders in your group buys.</p>
        </div>
      ) : loadError ? (
        <div className="empty">
          <div className="empty-mark error-mark" aria-hidden="true" />
          <h2>Could not load orders</h2>
          <p>{loadError}</p>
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
            <p>Orders placed in your group buys will show up here.</p>
          </div>
        )
      ) : (
        <>
          {error && <p className="form-error">{error}</p>}
          <article className="organizer-panel order-table">
            <div className="order-head">
              <span>Order</span>
              <span>Buyer</span>
              <span>Group</span>
              <span>Amount</span>
              <span>Status</span>
              <span>Placed</span>
              <span>Actions</span>
            </div>
            {orders.map((order) => (
              <div
                className="order-row is-clickable"
                key={order.id}
                onClick={() => navigate(`/organizer/orders/${order.id}`)}
              >
                <span className="order-row-link">#{order.id}</span>
                <span>{order.buyer_name ?? '-'}</span>
                <span>
                  <Link
                    className="order-group-link"
                    to={`/groups/${order.group_id}`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {order.group_title}
                  </Link>
                </span>
                <span>
                  {formatPrice(order.total_amount)}
                  {order.refund_amount > 0 && (
                    <small className="order-refund">{formatPrice(order.refund_amount)} refunded</small>
                  )}
                </span>
                <span className="order-status">{ORDER_STATUS_LABELS[order.status] ?? order.status}</span>
                <span className="order-date">{formatDate(order.created_at)}</span>
                <span className="order-actions" onClick={(e) => e.stopPropagation()}>
                  {(ORDER_ACTIONS[order.status] ?? []).map((action) => (
                    <button
                      key={action.status}
                      type="button"
                      className={action.danger ? 'danger' : ''}
                      disabled={updatingId === order.id}
                      onClick={() => handleStatusChange(order, action.status)}
                    >
                      {action.label}
                    </button>
                  ))}
                </span>
              </div>
            ))}
          </article>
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