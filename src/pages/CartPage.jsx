import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CartItem from "../components/CartItem";
import CartSummary from "../components/CartSummary";
import { useStore } from "../store";
import { apiRequest } from "../api";

function CartPage() {
  const { cartItems, cartCount, updateCart, removeFromCart, user, loading } = useStore();
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const navigate = useNavigate();
  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = appliedCoupon?.discount ?? 0;
  const total = Math.max(0, subtotal - discount);

  const applyCoupon = async (code) => {
    try {
      const coupon = await apiRequest("/api/coupons/apply", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      setAppliedCoupon(coupon);
      return { ok: true, message: `${coupon.code} applied — ${coupon.label}.` };
    } catch (error) {
      return { ok: false, message: error.message };
    }
  };

  return (
    <section className="market-container cart-page">
      <div className="market-breadcrumb"><Link to="/">Home</Link><span>›</span><span>Shopping cart</span></div>
      <div className="listing-heading cart-page-heading">
        <div><span className="market-kicker">ALMOST YOURS</span><h1>My cart <small>({cartCount} items)</small></h1></div>
        <span className="cart-trust-label">◈ Your cart is saved securely</span>
      </div>

      {loading ? <div className="cart-empty-state">Loading your cart…</div> : !cartItems.length ? (
        <div className="cart-empty-state"><span>◌</span><h2>Your cart is waiting for something good.</h2><p>Browse considered essentials and find your next favourite.</p><Link className="market-button" to="/search">Start shopping <span>→</span></Link></div>
      ) : (
        <div className="cart-page-layout">
          <div className="cart-list-panel">
            <div className="cart-list-header"><span>PRODUCT</span><span>QUANTITY</span><span>PRICE</span></div>
            {cartItems.map((item) => (
              <CartItem key={item.id} item={item} onQtyChange={(id, qty) => {
                setAppliedCoupon(null);
                return updateCart(id, qty);
              }} onRemove={(id) => {
                setAppliedCoupon(null);
                return removeFromCart(id);
              }} />
            ))}
            <Link className="continue-shopping" to="/search">← Continue shopping</Link>
          </div>
          <CartSummary
            subtotal={subtotal}
            discount={discount}
            total={total}
            appliedCoupon={appliedCoupon}
            onApplyCoupon={applyCoupon}
            onCheckout={() => navigate(user ? "/checkout" : "/login", user ? undefined : { state: { from: { pathname: "/checkout" } } })}
            isEmpty={!cartItems.length}
          />
        </div>
      )}
    </section>
  );
}

export default CartPage;
