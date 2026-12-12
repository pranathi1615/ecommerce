import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest } from "./api";

const StoreContext = createContext(null);

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider.");
  return store;
}

export function StoreProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [cartItems, setCartItems] = useState([]);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshCart = useCallback(async () => {
    const cart = await apiRequest("/api/cart");
    setCartItems(cart.items);
    return cart;
  }, []);

  const refreshProducts = useCallback(async () => {
    const data = await apiRequest("/api/products");
    setProducts(data);
    return data;
  }, []);

  useEffect(() => {
    apiRequest("/api/auth/me").then(async (auth) => {
      const [productData, cart] = await Promise.all([
        apiRequest("/api/products"),
        apiRequest("/api/cart"),
      ]);
      setUser(auth.user);
      setProducts(productData);
      setCartItems(cart.items);
    }).catch((loadError) => {
      setError(loadError.message);
    }).finally(() => setLoading(false));
  }, []);

  const runCartAction = useCallback(async (action) => {
    setError("");
    try {
      const cart = await action();
      setCartItems(cart.items);
      return cart;
    } catch (actionError) {
      setError(actionError.message);
      return null;
    }
  }, []);

  const addToCart = useCallback((productId, qty = 1) => runCartAction(() =>
    apiRequest("/api/cart", {
      method: "POST",
      body: JSON.stringify({ productId, qty }),
    })
  ), [runCartAction]);

  const updateCart = useCallback((productId, qty) => runCartAction(() =>
    apiRequest(`/api/cart/${productId}`, {
      method: "PUT",
      body: JSON.stringify({ qty }),
    })
  ), [runCartAction]);

  const removeFromCart = useCallback((productId) => runCartAction(() =>
    apiRequest(`/api/cart/${productId}`, { method: "DELETE" })
  ), [runCartAction]);

  const signOut = useCallback(async () => {
    await apiRequest("/api/auth/logout", { method: "POST", body: "{}" });
    setUser(null);
    await refreshCart();
  }, [refreshCart]);

  const cartCount = cartItems.reduce((sum, item) => sum + item.qty, 0);
  const value = useMemo(() => ({
    products,
    cartItems,
    cartCount,
    user,
    setUser,
    loading,
    error,
    setError,
    addToCart,
    updateCart,
    removeFromCart,
    refreshCart,
    refreshProducts,
    signOut,
  }), [
    products, cartItems, cartCount, user, loading, error,
    addToCart, updateCart, removeFromCart, refreshCart, refreshProducts, signOut,
  ]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
