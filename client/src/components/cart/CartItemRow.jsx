import { formatPrice } from '../../utils/format';

export default function CartItemRow({ item, onQuantityChange, onRemove }) {
  const name = item.item?.name ?? item.name;
  const specification = item.item?.specification;
  const price = item.item?.price ?? item.price;
  const stock = item.item?.stock ?? item.stock;
  const image = item.item?.image_url;

  return (
    <div className="cart-row">
      <div className="item-image small">
        {image ? <img src={image} alt={name} /> : <span>{name?.slice(0, 1).toUpperCase()}</span>}
      </div>
      <div>
        <h3>{name}</h3>
        {specification && <p>{specification}</p>}
      </div>
      <div className="stepper">
        <button type="button" onClick={() => onQuantityChange(item.id, item.quantity - 1)} disabled={item.quantity <= 1}>
          −
        </button>
        <span>{item.quantity}</span>
        <button
          type="button"
          onClick={() => onQuantityChange(item.id, item.quantity + 1)}
          disabled={stock != null && item.quantity >= stock}
        >
          +
        </button>
      </div>
      <strong>{formatPrice(price * item.quantity)}</strong>
      <button type="button" className="link" onClick={() => onRemove(item.id)}>
        Remove
      </button>
    </div>
  );
}