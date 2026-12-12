import { useState } from "react";
import { formatINR } from "../utils";

function CartSummary({ subtotal, discount, total, appliedCoupon, onApplyCoupon, onCheckout, isEmpty, hideCheckout = false }) {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState(null);
  const [applying, setApplying] = useState(false);

  const handleApply = async (event) => {
    event.preventDefault();
    if (!code.trim()) {
      setMessage({ ok: false, text: "Enter a coupon code first." });
      return;
    }
    setApplying(true);
    const result = await onApplyCoupon(code);
    setMessage({ ok: result.ok, text: result.message });
    if (result.ok) setCode("");
    setApplying(false);
  };

  return (
    <aside className="order-summary">
      <div className="summary-title"><h3>Order summary</h3><span>INR · ₹</span></div>
      <form className="coupon-form" onSubmit={handleApply}>
        <label htmlFor="coupon-code">Got a little something extra?</label>
        <div className="coupon-input-row">
          <input
            id="coupon-code"
            type="text"
            placeholder="Enter code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button type="submit" disabled={applying}>{applying ? "…" : "Apply"}</button>
        </div>
        {message && (
          <p className={`coupon-message ${message.ok ? "ok" : "error"}`} role="status">{message.text}</p>
        )}
        <p className="coupon-hint">Try <strong>TECH10</strong> or <strong>SAVE5000</strong></p>
      </form>

      <div className="summary-lines">
        <div><span>Subtotal</span><span>{formatINR(subtotal)}</span></div>
        {appliedCoupon && <div className="discount-line"><span>Discount · {appliedCoupon.code}</span><span>− {formatINR(discount)}</span></div>}
        <div><span>Shipping</span><span className="free-shipping">On us</span></div>
      </div>
      <div className="summary-total"><span>Total</span><strong>{formatINR(total)}</strong></div>
      {!hideCheckout && (
        <button className="checkout-button" onClick={onCheckout} disabled={isEmpty}>
          {isEmpty ? "Your bag is empty" : "Continue to checkout"} <span aria-hidden="true">↗</span>
        </button>
      )}
      <p className="tax-note">Taxes included. Shipping calculated at checkout.</p>
      <div className="payment-note"><span>◈</span> Safe, encrypted checkout</div>
    </aside>
  );
}

export default CartSummary;
