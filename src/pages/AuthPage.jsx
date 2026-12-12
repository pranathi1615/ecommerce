import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { apiRequest } from "../api";
import { useStore } from "../store";

function AuthPage({ mode }) {
  const registering = mode === "register";
  const { setUser, refreshCart } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(searchParams.get("error") ? "Google sign-in couldn't be completed. Try again or use email and password." : "");
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);

  useEffect(() => {
    apiRequest("/api/auth/config")
      .then((config) => setGoogleConfigured(config.googleConfigured))
      .catch(() => setGoogleConfigured(false))
      .finally(() => setConfigLoaded(true));
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest(registering ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify(registering ? { name, email, password } : { email, password }),
      });
      setUser(result.user);
      await refreshCart();
      const destination = location.state?.from?.pathname || "/account";
      navigate(destination, { replace: true });
    } catch (authError) {
      setError(authError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="auth-page market-container">
      <div className="auth-aside">
        <span className="market-kicker">THE GADGET STORE GOOD STUFF</span>
        <h1>Tech that<br />gets <span>you.</span></h1>
        <p>Sign in for a smoother checkout, one place for your orders, and good gear picked for you.</p>
        <div className="auth-benefit"><span>01</span><div><strong>Easy checkout</strong><small>Your details, ready when you are.</small></div></div>
        <div className="auth-benefit"><span>02</span><div><strong>Order updates</strong><small>Every delivery, all in one place.</small></div></div>
      </div>
      <div className="auth-card">
        <span className="market-kicker">{registering ? "WELCOME TO GADGET STORE" : "GOOD TO SEE YOU AGAIN"}</span>
        <h2>{registering ? "Create your account" : "Sign in"}</h2>
        <p className="auth-subtitle">{registering ? "It only takes a minute." : "Your next great find is just around the corner."}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <form className="auth-form" onSubmit={handleSubmit}>
          {registering && <label>Your name<input autoComplete="name" required minLength="2" maxLength="80" value={name} onChange={(event) => setName(event.target.value)} placeholder="How should we address you?" /></label>}
          <label>Email address<input type="email" autoComplete="email" required maxLength="254" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input type="password" autoComplete={registering ? "new-password" : "current-password"} required minLength="8" maxLength="72" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={registering ? "At least 8 characters" : "Your password"} /></label>
          <button className="market-button auth-submit" type="submit" disabled={busy}>{busy ? "One moment…" : registering ? "Create account" : "Sign in"} <span>→</span></button>
        </form>
        <div className="auth-divider"><span>OR</span></div>
        {googleConfigured ? (
          <a className="google-signin" href="/api/auth/google"><GoogleMark /> Continue with Google</a>
        ) : (
          <div className="google-disabled" title="Add Google OAuth credentials to enable this option"><GoogleMark /> Google sign-in <small>{configLoaded ? "Setup required" : "Checking…"}</small></div>
        )}
        {!googleConfigured && configLoaded && <p className="oauth-hint">Add Google OAuth credentials to the server environment to enable social sign-in.</p>}
        <p className="auth-switch">
          {registering ? "Already have an account?" : "New to Gadget Store?"}{" "}
          <Link to={registering ? "/login" : "/register"}>{registering ? "Sign in" : "Create an account"}</Link>
        </p>
        <p className="auth-legal">By continuing, you agree to our Terms of Service and Privacy Policy.</p>
      </div>
    </section>
  );
}

function GoogleMark() {
  return <span className="google-mark" aria-hidden="true">G</span>;
}

export default AuthPage;
