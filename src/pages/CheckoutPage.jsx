import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import CartSummary from "../components/CartSummary";
import { apiRequest } from "../api";
import { useStore } from "../store";

const initialAddress = { name: "", phone: "", line1: "", line2: "", city: "", state: "", postalCode: "" };

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function CheckoutPage() {
  const { user, cartItems, refreshCart, loading } = useStore();
  const navigate = useNavigate();
  const [address, setAddress] = useState(initialAddress);
  const [coupon, setCoupon] = useState(null);
  const [paymentConfig, setPaymentConfig] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const subtotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = coupon?.discount ?? 0;

  useEffect(() => {
    if (user) setAddress((current) => ({ ...current, name: current.name || user.name }));
  }, [user]);
  useEffect(() => {
    apiRequest("/api/auth/config")
      .then(setPaymentConfig)
      .catch(() => setPaymentConfig({ razorpayConfigured: false }));
  }, []);

  if (loading) return <section className="market-container checkout-empty">Loading your checkout…</section>;
  if (!user) return <Navigate to="/login" replace state={{ from: { pathname: "/checkout" } }} />;
  if (!cartItems.length) {
    return <section className="market-container checkout-empty"><h1>Your cart is empty.</h1><Link className="market-button" to="/search">Find something good <span>→</span></Link></section>;
  }

  const handlePayment = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const checkoutLoaded = await loadRazorpay();
      if (!checkoutLoaded) throw new Error("The payment window couldn't be loaded. Check your connection and try again.");
      const order = await apiRequest("/api/payments/razorpay/order", {
        method: "POST",
        body: JSON.stringify({ address, couponCode: coupon?.code ?? null }),
      });
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "Gadget Store",
        description: "Your Gadget Store order",
        order_id: order.razorpayOrderId,
        prefill: { name: address.name, email: order.customer.email, contact: address.phone },
        notes: { gadget_store_order_id: order.orderId },
        theme: { color: "#d41514" },
        handler: async (payment) => {
          try {
            const result = await apiRequest("/api/payments/razorpay/verify", {
              method: "POST",
              body: JSON.stringify({
                orderId: order.orderId,
                razorpayOrderId: payment.razorpay_order_id,
                razorpayPaymentId: payment.razorpay_payment_id,
                razorpaySignature: payment.razorpay_signature,
              }),
            });
            await refreshCart();
            navigate(`/orders/${result.orderId}`, { replace: true, state: { paid: true } });
          } catch (verifyError) {
            setError(verifyError.message);
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.open();
    } catch (paymentError) {
      setError(paymentError.message);
      setBusy(false);
    }
  };

  return (
    <section className="market-container checkout-page">
      <div className="market-breadcrumb"><Link to="/">Home</Link><span>›</span><Link to="/cart">Cart</Link><span>›</span><span>Checkout</span></div>
      <div className="checkout-title"><span className="market-kicker">ALMOST THERE</span><h1>Secure checkout</h1><div className="checkout-steps"><span className="done">01 Cart</span><i /><span className="current">02 Delivery</span><i /><span>03 Payment</span></div></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!paymentConfig?.razorpayConfigured && (
        <div className="payment-setup-notice">
          <strong>Payment setup required</strong>
          <span>Add Razorpay test credentials to the server environment. Checkout remains disabled until configured.</span>
        </div>
      )}
      <div className="checkout-layout">
        <form className="delivery-card" onSubmit={handlePayment}>
          <div className="delivery-heading"><span>01</span><div><h2>Delivery address</h2><p>Where should we send your order?</p></div></div>
          <div className="address-grid">
            <label className="address-wide">Full name<input required autoComplete="name" maxLength="120" value={address.name} onChange={(event) => setAddress({ ...address, name: event.target.value })} /></label>
            <label>Phone number<input required type="tel" autoComplete="tel" maxLength="20" value={address.phone} onChange={(event) => setAddress({ ...address, phone: event.target.value })} /></label>
            <label className="address-wide">Address line 1<input required autoComplete="address-line1" maxLength="120" value={address.line1} onChange={(event) => setAddress({ ...address, line1: event.target.value })} placeholder="House number, building, street" /></label>
            <label className="address-wide">Address line 2 <span className="optional">(optional)</span><input autoComplete="address-line2" maxLength="120" value={address.line2} onChange={(event) => setAddress({ ...address, line2: event.target.value })} placeholder="Area, landmark" /></label>
            <label>City<input required autoComplete="address-level2" maxLength="120" value={address.city} onChange={(event) => setAddress({ ...address, city: event.target.value })} /></label>
            <label>State<input required autoComplete="address-level1" maxLength="120" value={address.state} onChange={(event) => setAddress({ ...address, state: event.target.value })} /></label>
            <label>PIN code<input required autoComplete="postal-code" maxLength="12" value={address.postalCode} onChange={(event) => setAddress({ ...address, postalCode: event.target.value })} /></label>
          </div>
          <div className="payment-method-note"><span>◈</span><div><strong>Secure online payment</strong><small>UPI, cards, net banking &amp; more via Razorpay</small></div></div>
          <button className="market-button checkout-pay-button" type="submit" disabled={busy || !paymentConfig?.razorpayConfigured}>
            {busy ? "Opening secure payment…" : "Continue to payment"} <span>→</span>
          </button>
          <p className="checkout-terms">Your payment details are handled securely by Razorpay. Gadget Store does not store card details.</p>
        </form>
        <CartSummary
          subtotal={subtotal}
          discount={discount}
          total={subtotal - discount}
          appliedCoupon={coupon}
          onApplyCoupon={async (code) => {
            try {
              const result = await apiRequest("/api/coupons/apply", { method: "POST", body: JSON.stringify({ code }) });
              setCoupon(result);
              return { ok: true, message: `${result.code} applied — ${result.label}.` };
            } catch (couponError) {
              return { ok: false, message: couponError.message };
            }
          }}
          onCheckout={() => {}}
          isEmpty={false}
          hideCheckout
        />
      </div>
    </section>
  );
}

export default CheckoutPage;
