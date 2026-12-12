import { Link } from "react-router-dom";
import { useState } from "react";
import { useStore } from "../store";
import { formatINR } from "../utils";

function ProductCard({ product }) {
  const { addToCart } = useStore();
  const [adding, setAdding] = useState(false);

  const handleAdd = async () => {
    setAdding(true);
    try {
      await addToCart(product.id);
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="market-product-card">
      <Link to={`/product/${product.id}`} className="market-product-image">
        <img src={product.image} alt={product.name} loading="lazy" />
        <span className="market-product-tag">{product.tag}</span>
      </Link>
      <div className="market-product-copy">
        <Link to={`/product/${product.id}`} className="market-product-name">{product.name}</Link>
        <span className="market-product-category">{product.category}</span>
        <p>{product.description}</p>
        <div className="market-product-bottom">
          <strong>{formatINR(product.price)}</strong>
          <button type="button" onClick={handleAdd} disabled={adding} aria-label={`Add ${product.name} to cart`}>
            {adding ? "Adding…" : "Add to cart"} <span>+</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export default ProductCard;
