import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useStore } from "../store";

function Navbar() {
  const { cartCount, user } = useStore();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleSearch = (event) => {
    event.preventDefault();
    navigate(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : "/search");
    setMenuOpen(false);
  };

  return (
    <header className="market-header">
      <div className="market-header-main">
        <button
          type="button"
          className="market-mobile-menu"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >{menuOpen ? "×" : "☰"}</button>
        <Link className="market-brand" to="/" aria-label="Gadget Store home"><span className="brand-mark">G<span>.</span></span><span className="brand-name">GADGET STORE</span></Link>
        <form className="market-search" role="search" onSubmit={handleSearch}>
          <span aria-hidden="true">⌕</span>
          <input type="search" placeholder="Search for laptops, audio, accessories…" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search products" />
          <button type="submit">Search</button>
        </form>
        <nav className={`market-actions ${menuOpen ? "open" : ""}`} aria-label="Account and cart">
          <Link className="market-account-link" to={user ? "/account" : "/login"} onClick={() => setMenuOpen(false)}>
            <span className="account-link-icon">{user ? user.name.slice(0, 1).toUpperCase() : "♙"}</span>
            <span>{user ? user.name.split(" ")[0] : "Sign in"}</span>
          </Link>
          <Link className="market-cart-link" to="/cart" aria-label={`Cart, ${cartCount} items`} onClick={() => setMenuOpen(false)}>
            <span aria-hidden="true">▱</span><span>Cart</span><b>{cartCount}</b>
          </Link>
        </nav>
      </div>
      <div className={`market-category-nav ${menuOpen ? "open" : ""}`}>
        <Link to="/search" onClick={() => setMenuOpen(false)}>Shop all</Link>
        <Link to="/category/Computing" onClick={() => setMenuOpen(false)}>Computing</Link>
        <Link to="/category/Audio" onClick={() => setMenuOpen(false)}>Audio</Link>
        <Link to="/category/Desk%20setup" onClick={() => setMenuOpen(false)}>Desk setup</Link>
        <Link to="/category/Accessories" onClick={() => setMenuOpen(false)}>Accessories</Link>
        <span className="category-nav-promo">Thoughtful tech, delivered free over ₹5,000</span>
        <Link className="nav-help-link" to="/account" onClick={() => setMenuOpen(false)}>Need help?</Link>
      </div>
    </header>
  );
}

export default Navbar;
