import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useStore } from "../store";
import { ProductGrid } from "./HomePage";

const pageSize = 12;

function ProductListingPage() {
  const { products, loading } = useStore();
  const { category } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get("q") || "").trim();
  const filtered = useMemo(() => {
    const normalizedQuery = query.toLowerCase();
    return products.filter((product) => {
      const inCategory = !category || product.category.toLowerCase() === category.toLowerCase();
      const matchesSearch = !normalizedQuery || `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(normalizedQuery);
      return inCategory && matchesSearch;
    });
  }, [products, category, query]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const requestedPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const page = Math.min(Math.max(Number.isFinite(requestedPage) ? requestedPage : 1, 1), pageCount);
  const visibleProducts = filtered.slice((page - 1) * pageSize, page * pageSize);
  const changePage = (nextPage) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextPage === 1) nextParams.delete("page");
    else nextParams.set("page", String(nextPage));
    setSearchParams(nextParams);
  };
  const heading = query ? `Results for “${query}”` : category || "All products";

  return (
    <section className="market-container listing-page">
      <div className="market-breadcrumb"><Link to="/">Home</Link><span>›</span><span>{category || "Shop"}</span></div>
      <div className="listing-heading">
        <div><span className="market-kicker">{query ? "SEARCH THE STORE" : "THE WHOLE COLLECTION"}</span><h1>{heading}</h1><p>{loading ? "Finding the good stuff…" : `${filtered.length} products to explore`}</p></div>
        <Link to="/search" className="market-outline-button">All products</Link>
      </div>
      <ProductGrid products={visibleProducts} loading={loading} />
      {!loading && filtered.length > pageSize && (
        <nav className="listing-pagination" aria-label="Product pages">
          <button type="button" onClick={() => changePage(page - 1)} disabled={page === 1}>Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button type="button" onClick={() => changePage(page + 1)} disabled={page === pageCount}>Next</button>
        </nav>
      )}
    </section>
  );
}

export default ProductListingPage;
