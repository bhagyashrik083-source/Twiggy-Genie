import { useEffect, useState } from "react";
import { api } from "../api";

type Order = { id: string; restaurant_name: string; status: string; total: number; eta_minutes: number; items: Array<{ name: string; quantity: number }> };
type Props = { refreshKey: number };
const statuses = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export function OrdersPanel({ refreshKey }: Props) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  async function load() {
    try {
      const result = await api<{ orders: Order[] }>("/api/orders");
      setOrders(result.orders);
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load orders.");
    }
  }

  async function cancel(orderId: string) {
    try {
      await api(`/api/orders/${encodeURIComponent(orderId)}/cancel`, { method: "POST", body: JSON.stringify({}) });
      await load();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not cancel this order.");
    }
  }

  useEffect(() => { void load(); }, [refreshKey, tick]);
  useEffect(() => {
    const timer = window.setInterval(() => setTick((current) => current + 1), 15000);
    return () => window.clearInterval(timer);
  }, []);

  return <section><div className="section-heading"><div><p className="eyebrow">THE GOOD STUFF IS ON ITS WAY</p><h2>Your orders</h2></div><button className="secondary" onClick={() => void load()}>Refresh</button></div>
    {error && <p className="notice error">{error}</p>}
    {!orders.length && !error && <div className="card empty-state"><span className="empty-icon">⌁</span><h3>No orders yet</h3><p className="muted">Your placed orders and live status will show up here.</p></div>}
    <div className="orders-list">{orders.map((order) => <article className="card order-card" key={order.id}><div className="order-top"><div><p className="eyebrow">{order.restaurant_name}</p><h3>Order {order.id.slice(0, 8).toUpperCase()}</h3></div><strong>₹{order.total}</strong></div>{order.status === "CANCELLED" ? <span className="closed cancelled-badge">Cancelled</span> : <div className="order-status">{statuses.map((status, index) => <div className={`status-step ${statuses.indexOf(order.status) >= index ? "done" : ""}`} key={status}><span></span><small>{status.replaceAll("_", " ")}</small></div>)}</div>}<div className="order-bottom"><span>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(" · ")}</span><span>ETA about {order.eta_minutes} min</span></div>{["PLACED", "ACCEPTED"].includes(order.status) && <button className="text-button cancel-order" onClick={() => void cancel(order.id)}>Cancel order</button>}</article>)}</div>
  </section>;
}
