import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useStore } from "../store";
import { formatINR } from "../utils";

function ProductDetailPage() {
  const { productId } = useParams();
  const { products, loading, addToCart } = useStore();
  const navigate = useNavigate();
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const product = products.find((item) => item.id === Number(productId));

  const handleAdd = async (goToCart = false) => {
    if (!product) return;
    setAdding(true);
    try {
      await addToCart(product.id, quantity);
      if (goToCart) navigate("/cart");
    } finally {
      setAdding(false);
    }
  };

  if (loading) return <div className="market-container product-not-found">Loading product…</div>;
  if (!product) return <div className="market-container product-not-found"><h1>Product not found</h1><Link to="/search">Browse all products</Link></div>;

  return (
    <section className="market-container product-detail-page">
      <div className="market-breadcrumb"><Link to="/">Home</Link><span>›</span><Link to={`/category/${encodeURIComponent(product.category)}`}>{product.category}</Link><span>›</span><span>{product.name}</span></div>
      <div className="product-detail-layout">
        <div className="product-detail-photo"><img src={product.image} alt={product.name} /><span>{product.tag}</span></div>
        <div className="product-detail-info">
          <span className="market-kicker">{product.category.toUpperCase()} · GADGET STORE PICK</span>
          <h1>{product.name}</h1>
          <p className="product-detail-description">{product.description}</p>
          <p className="product-detail-note">Specifications are representative demo configurations. Confirm the exact variant and availability before purchase.</p>
          <div className="product-rating"><span>4.6 ★</span><small>Customer favourite</small></div>
          <div className="product-detail-price">{formatINR(product.price)} <small>Inclusive of all taxes</small></div>
          <div className="product-delivery"><span>✓</span><div><strong>Free delivery</strong><small>Usually delivered in 3–5 business days</small></div></div>
          <div className="product-detail-quantity"><span>Quantity</span><div><button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button><span>{quantity}</span><button type="button" onClick={() => setQuantity((value) => Math.min(99, value + 1))}>+</button></div></div>
          <div className="product-detail-actions">
            <button type="button" className="market-button" disabled={adding} onClick={() => handleAdd(true)}>{adding ? "Adding…" : "Buy now"} <span>→</span></button>
            <button type="button" className="market-outline-button" disabled={adding} onClick={() => handleAdd(false)}>{adding ? "Adding…" : "Add to cart"} <span>＋</span></button>
          </div>
          <div className="product-policies"><p><strong>Easy returns</strong><span>Return within 30 days</span></p><p><strong>Gadget Store promise</strong><span>Support whenever you need it</span></p></div>
        </div>
      </div>
    </section>
  );
}

export default ProductDetailPage;
