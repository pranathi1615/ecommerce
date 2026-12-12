import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { apiRequest } from "../api";
import { useStore } from "../store";
import { formatINR } from "../utils";

function OrderPage() {
  const { orderId } = useParams();
  const { user, loading } = useStore();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return;
    apiRequest(`/api/orders/${orderId}`).then(setOrder).catch((loadError) => setError(loadError.message));
  }, [orderId, user]);

  if (loading) return <section className="market-container order-page">Loading order…</section>;
  if (!user) return <Navigate to="/login" replace state={{ from: { pathname: `/orders/${orderId}` } }} />;
  if (error) return <section className="market-container order-page"><p className="form-error">{error}</p><Link to="/account">Back to account</Link></section>;
  if (!order) return <section className="market-container order-page">Loading order…</section>;

  return (
    <section className="market-container order-page">
      <div className={`order-result-icon ${order.payment_status === "paid" ? "success" : ""}`}>{order.payment_status === "paid" ? "✓" : "◷"}</div>
      <span className="market-kicker">{order.payment_status === "paid" ? "PAYMENT CONFIRMED" : "ORDER STATUS"}</span>
      <h1>{order.payment_status === "paid" ? "Your order is in good hands." : "Your order is being processed."}</h1>
      <p className="order-thanks">Order <strong>#{order.id.slice(0, 8).toUpperCase()}</strong> · {new Date(`${order.created_at.replace(" ", "T")}Z`).toLocaleDateString("en-IN")}</p>
      <div className="order-detail-card">
        <div className="order-detail-heading"><h2>Order summary</h2><span className={`order-status ${order.payment_status}`}>{order.payment_status.replace("_", " ")}</span></div>
        {order.items.map((item, index) => <div className="order-line" key={`${item.product_name}-${index}`}><span>{item.product_name} <small>× {item.qty}</small></span><strong>{formatINR(item.unit_price * item.qty)}</strong></div>)}
        <div className="order-line"><span>Subtotal</span><span>{formatINR(order.subtotal)}</span></div>
        {order.discount > 0 && <div className="order-line"><span>Discount</span><span>− {formatINR(order.discount)}</span></div>}
        <div className="order-total"><span>Total paid</span><strong>{formatINR(order.total)}</strong></div>
      </div>
      {order.shipping_address && <div className="order-address"><span className="market-kicker">DELIVERING TO</span><p><strong>{order.shipping_address.name}</strong><br />{order.shipping_address.line1}{order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""}<br />{order.shipping_address.city}, {order.shipping_address.state} {order.shipping_address.postalCode}<br />{order.shipping_address.phone}</p></div>}
      <div className="order-actions"><Link className="market-button" to="/search">Keep exploring <span>→</span></Link><Link className="market-outline-button" to="/account">View my orders</Link></div>
    </section>
  );
}

export default OrderPage;
