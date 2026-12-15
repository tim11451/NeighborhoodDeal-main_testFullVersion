import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchItemDetail } from '../../api/groups';
import { addCartItem } from '../../api/cart';
import { useAuth } from '../../context/AuthContext';
import {
  GROUP_RESULT_LABELS,
  GROUP_STATUS_LABELS,
  ITEM_RESULT_LABELS,
  formatDate,
  formatPrice,
} from '../../utils/format';

export default function ItemDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchItemDetail(id)
      .then(setItem)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAdd = async () => {
    if (!user) {
      navigate('/login', { state: { from: `/items/${id}` } });
      return;
    }
    try {
      await addCartItem({ group_item_id: item.id, quantity: 1 });
      setNotice(`Added "${item.name}" to cart`);
    } catch (err) {
      setNotice(err.message);
    }
  };

  if (loading) {
    return (
      <section className="content">
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading item</h2>
          <p>Fetching item details.</p>
        </div>
      </section>
    );
  }

  if (error || !item) {
    return (
      <section className="content">
        <Link to="/" className="back">
          ← Back to group buys
        </Link>
        <div className="empty">
          <div className="empty-mark error-mark" aria-hidden="true" />
          <h2>Could not load this item</h2>
          <p>{error || 'Item not found'}</p>
        </div>
      </section>
    );
  }

  const isOpen = item.group_status === 'OPEN';
  const canBuy = user?.role !== 'organizer';
  const canManage = user?.role === 'organizer' && item.group_organizer_id === user?.id;
  const soldOut = item.stock <= 0;

  return (
    <section className="content group-page">
      <Link to={`/groups/${item.group_id}`} className="back">
        ← Back to group buy
      </Link>
      {notice && (
        <p className="notice">
          {notice}
          <button type="button" onClick={() => setNotice('')}>
            ×
          </button>
        </p>
      )}
      <article className="item-detail-card">
        <div className="item-detail-main">
          <div className="item-detail-media">
            {item.image_url ? (
              <img src={item.image_url} alt={item.name} />
            ) : (
              <span>{item.name.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <div className="item-detail-info">
            <div className="item-detail-pills">
              <span className="pill">{item.group_category}</span>
              <span className="pill">{GROUP_STATUS_LABELS[item.group_status] ?? item.group_status}</span>
              {item.group_status === 'ENDED' && (
                <span
                  className={`item-result ${
                    item.result_status === 'SUCCESS' ? 'success' : 'failed'
                  }`}
                >
                  {ITEM_RESULT_LABELS[item.result_status] ?? item.result_status}
                </span>
              )}
            </div>
            <h1>{item.name}</h1>
            {item.description && <p className="item-detail-description">{item.description}</p>}
            <strong className="item-detail-price">
              {formatPrice(item.price)}
              {item.specification && <span className="price-spec"> / {item.specification}</span>}
            </strong>
            <p className="item-detail-stock">
              {item.stock} / {item.total_stock ?? item.stock} · Min {item.min_quantity} to form
            </p>
            {canManage && item.group_status !== 'ENDED' && (
              <button
                type="button"
                className="add-cart item-detail-add"
                onClick={() =>
                  navigate(`/organizer/groups/${item.group_id}`, { state: { editItemId: item.id } })
                }
              >
                Edit
              </button>
            )}
            {canBuy && (
              <button
                type="button"
                className="add-cart item-detail-add"
                disabled={!isOpen || soldOut}
                onClick={handleAdd}
              >
                {!isOpen ? 'Group closed' : soldOut ? 'Sold out' : 'Add to cart'}
              </button>
            )}
          </div>
        </div>
        <div className="group-facts">
          <span>
            <small>Group</small>
            <b>
              <Link to={`/groups/${item.group_id}`}>{item.group_title}</Link>
            </b>
          </span>
          {item.organizer_name && (
            <span>
              <small>Organizer</small>
              <b>{item.organizer_name}</b>
            </span>
          )}
          {item.group_pickup_address && (
            <span>
              <small>Pickup</small>
              <b>{item.group_pickup_address}</b>
            </span>
          )}
          {item.group_deadline && (
            <span>
              <small>Closes</small>
              <b>{formatDate(item.group_deadline)}</b>
            </span>
          )}
          {item.group_status === 'ENDED' && (
            <span>
              <small>Result</small>
              <b>{GROUP_RESULT_LABELS[item.group_result_status] ?? item.group_result_status}</b>
            </span>
          )}
        </div>
      </article>
    </section>
  );
}