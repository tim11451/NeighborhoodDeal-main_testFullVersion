import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchGroup, fetchGroupItems } from '../../api/groups';
import { addCartItem } from '../../api/cart';
import { updateGroup } from '../../api/organizer';
import { useAuth } from '../../context/AuthContext';
import { GROUP_RESULT_LABELS, GROUP_STATUS_LABELS, ITEM_RESULT_LABELS, formatDate, formatPrice, groupTone } from '../../utils/format';

export default function GroupDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [items, setItems] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const backTo = user?.role === 'organizer' ? '/organizer/groups' : '/';
  const backLabel = user?.role === 'organizer' ? '← My group buys' : '← Back to group buys';

  useEffect(() => {
    Promise.all([fetchGroup(id), fetchGroupItems(id)])
      .then(([detail, list]) => {
        setGroup(detail);
        setItems(list);
        setQuantities(Object.fromEntries(list.map((item) => [item.id, 1])));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const setQuantity = (itemId, quantity) => {
    setQuantities((current) => ({ ...current, [itemId]: quantity }));
  };

  const handleAdd = async (item) => {
    if (!user) {
      navigate('/login', { state: { from: `/groups/${id}` } });
      return;
    }
    try {
      await addCartItem({ group_item_id: item.id, quantity: quantities[item.id] ?? 1 });
      setNotice(`Added "${item.name}" to cart`);
    } catch (err) {
      setNotice(err.message);
    }
  };

  const changeStatus = async (status) => {
    setToggling(true);
    setNotice('');
    try {
      const updated = await updateGroup(group.id, { status });
      setGroup((current) => ({ ...current, ...updated }));
      setItems(await fetchGroupItems(id));
    } catch (err) {
      setNotice(err.message);
    } finally {
      setToggling(false);
    }
  };

  const handleCopy = () => {
    navigate('/organizer/groups/new', {
      state: {
        copyFrom: {
          id: group.id,
          title: group.title,
          category: group.category,
        },
      },
    });
  };

  if (loading) {
    return (
      <section className="content">
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading group buy</h2>
          <p>Fetching items for this group.</p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="content">
        <Link to={backTo} className="back">
          {backLabel}
        </Link>
        <div className="empty">
          <div className="empty-mark error-mark" aria-hidden="true" />
          <h2>Could not load this group buy</h2>
          <p>{error}</p>
        </div>
      </section>
    );
  }

  if (!group) return null;

  const isOpen = group.status === 'OPEN';
  const canBuy = user?.role !== 'organizer';
  const canManage = user?.role === 'organizer' && group.organizer_id === user?.id;

  return (
    <section className="content group-page">
      <Link to={backTo} className="back">
        {backLabel}
      </Link>
      {notice && (
        <p className="notice">
          {notice}
          <button type="button" onClick={() => setNotice('')}>
            ×
          </button>
        </p>
      )}
      <article className={`group-card ${groupTone(group.id)}`}>
        <div className="group-intro">
          {canManage && group.status !== 'ENDED' ? (
              <button
                type="button"
                className={`pill group-status group-status-toggle ${isOpen ? 'is-open' : 'is-closed'}`}
                disabled={toggling}
                onClick={() => changeStatus(isOpen ? 'CLOSED' : 'OPEN')}
                aria-label={isOpen ? 'Close group' : 'Open group'}
                title={isOpen ? 'Close group' : 'Open group'}
              >
                {toggling ? 'Updating...' : GROUP_STATUS_LABELS[group.status] ?? group.status}
              </button>
            ) : (
              <span className={`pill group-status ${isOpen ? 'is-open' : 'is-closed'}`}>{GROUP_STATUS_LABELS[group.status] ?? group.status}</span>
            )}
          <div className="group-head-actions">
            {canManage && group.status !== 'ENDED' && (
              <Link to={`/organizer/groups/${group.id}`} className="group-action">
                Edit
              </Link>
            )}
            {canManage && group.status === 'ENDED' && (
              <>
                <button type="button" className="group-action" onClick={handleCopy}>
                  Copy to new group
                </button>
              </>
            )}
            {user?.role === 'consumer' && (
              <Link to={`/messages/${group.organizer_id}`} className="group-action">
                Message
              </Link>
            )}
          </div>
          <h3>{group.title}</h3>
          <p>{group.organizer_name ? `Organizer: ${group.organizer_name}` : `Group #${group.id}`}</p>
          <div className="abstract-shapes" />
        </div>
        {(group.pickup_address || group.deadline || group.status !== 'OPEN') && (
          <div className="group-facts">
            {group.pickup_address && (
              <span>
                <small>Pickup</small>
                <b>{group.pickup_address}</b>
              </span>
            )}
            {group.deadline && (
              <span>
                <small>Closes</small>
                <b>{formatDate(group.deadline)}</b>
              </span>
            )}
            {group.status === 'ENDED' && (
              <span>
                <small>Result</small>
                <b>{GROUP_RESULT_LABELS[group.result_status] ?? group.result_status}</b>
              </span>
            )}
          </div>
        )}
        <div className="items">
          {canManage && group.status !== 'ENDED' && (
            <div className="items-head">
              <span>Items</span>
              <Link
                to={`/organizer/groups/${group.id}`}
                state={{ newItem: true }}
                className="items-new"
                aria-label="New item"
                title="New item"
              >
                <span aria-hidden="true">+</span> Add item
              </Link>
            </div>
          )}
          {items.length === 0 && <p className="muted">No items in this group yet.</p>}
          {items.map((item) => {
            const quantity = quantities[item.id] ?? 1;
            const soldOut = item.stock <= 0;
            return (
              <div
                className="item is-clickable"
                key={item.id}
                onClick={() => navigate(`/items/${item.id}`)}
              >
                <span className="item-image">
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} />
                  ) : (
                    <span>{item.name.slice(0, 1).toUpperCase()}</span>
                  )}
                </span>
                <div className="item-info">
                  <h4>{item.name}</h4>
                  {item.description && <p className="item-desc">{item.description}</p>}
                  <strong>
                    {formatPrice(item.price)}
                    {item.specification && <span className="price-spec"> / {item.specification}</span>}
                  </strong>
                </div>
                <div className="item-stats">
                  <span aria-label="Stock / Total">
                    <b>
                      {item.total_stock != null
                        ? `${item.stock} / ${item.total_stock}`
                        : 'Unavailable'}
                    </b>
                  </span>
                  {item.result_status === 'FAILED' && (
                    <span className="item-result failed">{ITEM_RESULT_LABELS.FAILED}</span>
                  )}
                </div>
                {isOpen && canBuy && (
                  <div className="stepper" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      disabled={soldOut || quantity <= 1}
                      onClick={() => setQuantity(item.id, quantity - 1)}
                    >
                      −
                    </button>
                    <span>{quantity}</span>
                    <button
                      type="button"
                      disabled={soldOut || quantity >= item.stock}
                      onClick={() => setQuantity(item.id, quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                )}
                {isOpen && canBuy && (
                  <button
                    type="button"
                    className="add-cart"
                    disabled={soldOut}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAdd(item);
                    }}
                  >
                    {soldOut ? 'Sold out' : 'Add to cart'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </article>
      {canBuy ? (
        <p className="group-tip">Checkout places one order per group buy.</p>
      ) : (
        <p className="group-tip">Organizers manage group buys and cannot place orders.</p>
      )}
    </section>
  );
}
