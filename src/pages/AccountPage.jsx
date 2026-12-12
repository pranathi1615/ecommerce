import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { apiRequest } from "../api";
import { useStore } from "../store";
import { formatINR } from "../utils";

function AccountPage() {
  const { user, signOut, loading } = useStore();
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiRequest("/api/orders").then(setOrders).catch((loadError) => setError(loadError.message));
  }, [user]);

  if (loading) return <section className="market-container account-page">Loading your account…</section>;
  if (!user) return <Navigate to="/login" replace state={{ from: { pathname: "/account" } }} />;

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <section className="market-container account-page">
      <div className="market-breadcrumb"><Link to="/">Home</Link><span>›</span><span>My account</span></div>
      <div className="account-heading"><div className="account-avatar">{user.name.slice(0, 1).toUpperCase()}</div><div><span className="market-kicker">YOUR GADGET STORE ACCOUNT</span><h1>Hello, {user.name.split(" ")[0]}.</h1><p>{user.email}</p></div><button className="market-outline-button" type="button" onClick={handleSignOut} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button></div>
      <div className="account-content">
        <div className="account-side-nav"><span className="active">My orders</span><span>Account details</span><span>Delivery addresses</span></div>
        <div className="account-orders">
          <div className="account-section-title"><div><span className="market-kicker">YOUR PURCHASES</span><h2>Order history</h2></div><span>{orders.length} orders</span></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {!orders.length && !error ? <div className="account-empty"><span>▤</span><h3>No orders just yet</h3><p>Your next favourite is waiting to be found.</p><Link className="market-button" to="/search">Explore the store <span>→</span></Link></div> : null}
          <div className="account-order-list">
            {orders.map((order) => (
              <Link to={`/orders/${order.id}`} className="account-order-row" key={order.id}>
                <span className="order-id">#{order.id.slice(0, 8).toUpperCase()}<small>{new Date(`${order.created_at.replace(" ", "T")}Z`).toLocaleDateString("en-IN")}</small></span>
                <span className={`order-status ${order.payment_status}`}>{order.payment_status.replace("_", " ")}</span>
                <strong>{formatINR(order.total)}</strong><span className="order-open">View →</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export default AccountPage;
