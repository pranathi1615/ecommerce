import { Link } from "react-router-dom";
import { useStore } from "../store";
import ProductCard from "../components/ProductCard";

const categoryVisuals = [
  { name: "Computing", icon: "▣", detail: "Work & play" },
  { name: "Audio", icon: "◖", detail: "Find your focus" },
  { name: "Desk setup", icon: "⌘", detail: "Make it yours" },
  { name: "Accessories", icon: "⌁", detail: "Small things, big help" },
];

function HomePage() {
  const { products, loading } = useStore();
  return (
    <div className="store-page">
      <section className="market-hero">
        <div className="market-hero-copy">
          <span className="market-kicker"><i /> THE TECH EDIT · 2026</span>
          <h1>Better tech.<br /><span>Better every day.</span></h1>
          <p>Discover gear that works as hard as you do. Great picks, honest prices, delivered to your door.</p>
          <Link className="market-button" to="/search">Shop the collection <span>→</span></Link>
          <div className="market-hero-points">
            <span>✓ Free delivery over ₹5,000</span><span>✓ Easy 30-day returns</span>
          </div>
        </div>
        <div className="market-hero-image">
          <img src="https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1400&q=85" alt="Laptop for work and play" />
          <div className="hero-image-shade" />
          <div className="hero-float-card"><span>THE EVERYDAY PRO</span><strong>Power through<br />your day.</strong><Link to="/product/1">Explore Dell Inspiron <span>↗</span></Link></div>
          <span className="hero-image-index">01 / 06</span>
        </div>
      </section>

      <section className="category-panel market-container">
        <div className="market-section-head">
          <div><span className="market-kicker">SHOP BY CATEGORY</span><h2>Find your next favourite</h2></div>
          <Link className="market-text-link" to="/search">View everything <span>→</span></Link>
        </div>
        <div className="category-tiles">
          {categoryVisuals.map((category, index) => (
            <Link to={`/category/${encodeURIComponent(category.name)}`} className={`category-tile category-tile-${index + 1}`} key={category.name}>
              <span className="category-tile-icon">{category.icon}</span>
              <span className="category-tile-copy"><strong>{category.name}</strong><small>{category.detail}</small></span>
              <span className="category-tile-arrow">↗</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="market-container featured-products">
        <div className="market-section-head">
          <div><span className="market-kicker">HANDPICKED FOR YOU</span><h2>Popular right now</h2></div>
          <Link className="market-text-link" to="/search">Shop all products <span>→</span></Link>
        </div>
        <ProductGrid products={products.slice(0, 8)} loading={loading} />
      </section>

      <section className="market-promo">
        <div className="market-container market-promo-inner">
          <div><span className="market-kicker">A BETTER WAY TO SHOP</span><h2>Good gear.<br />No guesswork.</h2><p>Clear details, real value, and support from people who know their stuff.</p></div>
          <div className="promo-benefits"><p><span>01</span><strong>Picked with purpose</strong><small>Fewer, better products. No endless scrolling.</small></p><p><span>02</span><strong>Prices that make sense</strong><small>Quality tech at a price you can feel good about.</small></p><p><span>03</span><strong>Here when you need us</strong><small>Helpful support from order to doorstep.</small></p></div>
        </div>
      </section>
    </div>
  );
}

export function ProductGrid({ products, loading, emptyMessage = "No products found. Try another search." }) {
  if (loading) {
    return <div className="market-product-grid">{Array.from({ length: 4 }, (_, index) => <div className="market-product-skeleton" key={index} />)}</div>;
  }
  if (!products.length) return <p className="market-empty">{emptyMessage}</p>;
  return <div className="market-product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
}

export default HomePage;
