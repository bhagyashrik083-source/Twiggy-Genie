import { useCallback, useEffect, useState } from "react";
import { api, getToken, setToken, type Profile } from "./api";
import { AuthForm } from "./components/AuthForm";
import { CartPanel } from "./components/CartPanel";
import { ChatPanel } from "./components/ChatPanel";
import { MenuPanel } from "./components/MenuPanel";
import { OrdersPanel } from "./components/OrdersPanel";
import { ProfileSettings } from "./components/ProfileSettings";
import { RestaurantList, type Restaurant } from "./components/RestaurantList";
import "./App.css";

type Cart = { items: Array<{ dish_id: string; name: string; price: number; quantity: number; restaurant_name: string; is_open: boolean }>; total: number };
type Tab = "discover" | "genie" | "cart" | "orders" | "profile";

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>("discover");
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [cart, setCart] = useState<Cart>({ items: [], total: 0 });
  const [error, setError] = useState("");
  const [orderRefresh, setOrderRefresh] = useState(0);

  const loadCart = useCallback(async () => {
    try {
      setCart(await api<Cart>("/api/cart"));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load cart.");
    }
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api<{ user: Profile }>("/api/auth/me").then((result) => setProfile(result.user)).catch(() => {
      setToken(null);
      setProfile(null);
    });
  }, []);

  useEffect(() => {
    if (profile) void loadCart();
  }, [profile, loadCart]);

  function logout() {
    setToken(null);
    setProfile(null);
    setRestaurant(null);
    setCart({ items: [], total: 0 });
  }

  function receivedOrder() {
    setOrderRefresh((current) => current + 1);
    setTab("orders");
    void loadCart();
  }

  if (!profile) return <><AuthForm onLogin={setProfile} onError={setError} />{error && <div className="toast error">{error}</div>}</>;

  const nav: Array<{ id: Tab; label: string; icon: string }> = [
    { id: "discover", label: "Discover", icon: "⌕" },
    { id: "genie", label: "Ask Genie", icon: "✦" },
    { id: "cart", label: "Your bag", icon: "♡" },
    { id: "orders", label: "Orders", icon: "⌁" },
    { id: "profile", label: "Preferences", icon: "◉" },
  ];

  return <div className="app-shell">
    <header className="topbar"><button className="wordmark" onClick={() => { setTab("discover"); setRestaurant(null); }}><span className="brand-mark small">tg</span><span>Twiggy <em>Genie</em></span></button>
      <nav className="desktop-nav">{nav.map((item) => <button key={item.id} className={tab === item.id ? "nav-link active" : "nav-link"} onClick={() => { setTab(item.id); setRestaurant(null); }}>{item.label}{item.id === "cart" && cart.items.length > 0 && <span className="nav-count">{cart.items.length}</span>}</button>)}</nav>
      <div className="user-chip"><span className="avatar">{profile.city.slice(0, 1)}</span><span>{profile.city}</span><button className="text-button logout" onClick={logout}>Sign out</button></div>
    </header>
    <main className="main-content"><div className="welcome-line"><div><p className="eyebrow">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }).toUpperCase()}</p><h1>{tab === "discover" ? "A little something delicious." : nav.find((item) => item.id === tab)?.label}</h1></div>{tab !== "profile" && <div className="profile-tags"><span>{profile.diet}</span>{profile.allergens.map((allergen) => <span key={allergen}>No {allergen}</span>)}</div>}</div>
      {error && <div className="notice error dismissible">{error}<button onClick={() => setError("")}>×</button></div>}
      {tab === "discover" && (restaurant
        ? <MenuPanel restaurant={restaurant} onBack={() => setRestaurant(null)} onCartChanged={() => void loadCart()} onError={setError} />
        : <RestaurantList profile={profile} onSelect={setRestaurant} />)}
      {tab === "genie" && <ChatPanel onCartChanged={() => void loadCart()} onOrder={receivedOrder} onError={setError} />}
      {tab === "cart" && <CartPanel cart={cart} onChanged={() => void loadCart()} onOrder={receivedOrder} onError={setError} />}
      {tab === "orders" && <OrdersPanel refreshKey={orderRefresh} />}
      {tab === "profile" && <ProfileSettings profile={profile} onSaved={setProfile} />}
    </main>
    <footer className="footer"><span>Made with care for every craving.</span><span>Food preferences are checked server-side before ordering.</span></footer>
    <nav className="mobile-nav">{nav.map((item) => <button key={item.id} className={tab === item.id ? "mobile-nav-item active" : "mobile-nav-item"} onClick={() => { setTab(item.id); setRestaurant(null); }}><span>{item.icon}</span>{item.label}</button>)}</nav>
  </div>;
}
