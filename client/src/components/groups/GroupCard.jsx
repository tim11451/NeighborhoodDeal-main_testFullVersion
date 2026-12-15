import { useNavigate } from 'react-router-dom';
import { formatDate, formatPrice, groupTone } from '../../utils/format';

export default function GroupCard({ group }) {
  const navigate = useNavigate();

  return (
    <article
      className={`group-card ${groupTone(group.id)} is-clickable`}
      onClick={() => navigate(`/groups/${group.id}`)}
    >
      <div className="group-intro">
        <div className="group-title-row">
          <h3>{group.title}</h3>
          <span className="pill">{group.category}</span>
        </div>
        <p>
          {group.organizer_name ? `Organizer: ${group.organizer_name}` : `Group #${group.id}`}
          {group.pickup_address ? ` · Pickup: ${group.pickup_address}` : ''}
        </p>
        <div className="abstract-shapes" />
      </div>
      {group.top_items?.length > 0 && (
        <div className="group-top-items">
          {group.top_items.map((item) => (
            <div className="item group-top-item" key={item.id}>
              <div className="item-image small">
                {item.image_url ? (
                  <img src={item.image_url} alt={item.name} />
                ) : (
                  <span>{item.name.slice(0, 1).toUpperCase()}</span>
                )}
              </div>
              <div className="item-info">
                <h4>{item.name}</h4>
                {item.description && <p className="item-desc">{item.description}</p>}
                <strong>
                  {formatPrice(item.price)}
                  {item.specification && <span className="price-spec"> / {item.specification}</span>}
                </strong>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="group-card-foot">
        <span>
          {group.deadline ? `Closes ${formatDate(group.deadline)}` : 'Neighbourhood group buy'}
        </span>
        <span className="group-card-cta">View group →</span>
      </div>
    </article>
  );
}