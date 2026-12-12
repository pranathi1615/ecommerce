import { formatINR } from "../utils";

function CartItem({ item, onQtyChange, onRemove, disabled }) {
  return (
    <article className="bag-item">
      <div className="bag-product">
        <img src={item.image} alt={item.name} />
        <div>
          <p className="product-category">{item.category}</p>
          <h3>{item.name}</h3>
          <button type="button" className="remove-btn" onClick={() => onRemove(item.id)} disabled={disabled}>
            Remove <span aria-hidden="true">×</span>
          </button>
        </div>
      </div>
      <div className="quantity-control" aria-label={`Quantity for ${item.name}`}>
        <button
          type="button"
          onClick={() => onQtyChange(item.id, item.qty - 1)}
          disabled={disabled || item.qty <= 1}
          aria-label={`Decrease quantity of ${item.name}`}
        >−</button>
        <span>{item.qty.toString().padStart(2, "0")}</span>
        <button
          type="button"
          onClick={() => onQtyChange(item.id, item.qty + 1)}
          disabled={disabled || item.qty >= 99}
          aria-label={`Increase quantity of ${item.name}`}
        >+</button>
      </div>
      <div className="bag-item-price">
        <strong>{formatINR(item.price * item.qty)}</strong>
        {item.qty > 1 && <span>{formatINR(item.price)} / item</span>}
      </div>
    </article>
  );
}

export default CartItem;
