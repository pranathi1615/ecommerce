import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import { StoreProvider, useStore } from "./store";
import HomePage from "./pages/HomePage";
import ProductListingPage from "./pages/ProductListingPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import CartPage from "./pages/CartPage";
import AuthPage from "./pages/AuthPage";
import CheckoutPage from "./pages/CheckoutPage";
import AccountPage from "./pages/AccountPage";
import OrderPage from "./pages/OrderPage";
import "./App.css";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Storefront() {
  const { error, setError, loading, user } = useStore();
  return (
    <div className="app-shell marketplace-shell">
      <ScrollToTop />
      <Navbar />
      {error && (
        <div className="global-feedback" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">×</button>
        </div>
      )}
      <main className="market-main" aria-busy={loading}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/search" element={<ProductListingPage />} />
          <Route path="/category/:category" element={<ProductListingPage />} />
          <Route path="/product/:productId" element={<ProductDetailPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/login" element={user ? <Navigate to="/account" replace /> : <AuthPage mode="login" />} />
          <Route path="/register" element={user ? <Navigate to="/account" replace /> : <AuthPage mode="register" />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders/:orderId" element={<OrderPage />} />
          <Route path="*" element={<div className="not-found"><span>404</span><h1>That page isn't here.</h1><a className="market-button" href="/">Back to storefront</a></div>} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <StoreProvider>
        <Storefront />
      </StoreProvider>
    </BrowserRouter>
  );
}

export default App;
