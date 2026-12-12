import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="site-footer" id="footer">
      <div className="col">
        <Link className="footer-brand" to="/"><span className="brand-mark">G<span>.</span></span> GADGET STORE</Link>
        <p>Less noise. Better things.<br />Made for everyday momentum.</p>
      </div>
      <div className="col">
        <h4>Explore</h4>
        <Link to="/search">All gear</Link>
        <Link to="/cart">Your cart</Link>
        <Link to="/account">My account</Link>
      </div>
      <div className="col">
        <h4>Here to help</h4>
        <a href="mailto:hello@gadgetstore.example">Email our team</a>
        <Link to="/search">Shipping &amp; returns</Link>
        <Link to="/search">Care guide</Link>
      </div>
      <div className="footer-bottom"><span>© 2026 GADGET STORE — considered tech essentials</span><span>Designed for the everyday.</span></div>
    </footer>
  );
}

export default Footer;
