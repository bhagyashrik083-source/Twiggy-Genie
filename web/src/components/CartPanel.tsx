import { useState } from "react";
import { api, post } from "../api";

type Cart = { items: Array<{ dish_id: string; name: string; price: number; quantity: number; restaurant_name: string; is_open: boolean }>; total: number };
type Preview = { confirmationId: string; items: Array<{ name: string; unitPrice: number; quantity: number }>; total: number; etaMinutes: number; requiresHighValueConfirmation: boolean };
type Props = { cart: Cart; onChanged: () => void; onOrder: (order: unknown) => void; onError: (message: string) => void };

export function CartPanel({ cart, onChanged, onOrder, onError }: Props) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function update(dishId: string, quantity: number) {
    try {
      if (quantity <= 0) await api(`/api/cart/items/${encodeURIComponent(dishId)}`, { method: "DELETE" });
      else await api(`/api/cart/items/${encodeURIComponent(dishId)}`, { method: "PATCH", body: JSON.stringify({ quantity }) });
      setPreview(null);
      onChanged();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not update cart.");
    }
  }

  async function makePreview() {
    setBusy(true);
    try {
      setPreview(await post<Preview>("/api/orders/preview", {}));
      setHighValueConfirmed(false);
      onError("");
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not preview order.");
    } finally {
      setBusy(false);
    }
  }

  async function place() {
    if (!preview || (preview.requiresHighValueConfirmation && !highValueConfirmed)) return;
    setBusy(true);
    try {
      const result = await post("/api/orders", { confirmationId: preview.confirmationId, confirmed: true, confirmHighValue: highValueConfirmed });
      onOrder(result);
      setPreview(null);
      onChanged();
      onError("");
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not place order.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="card cart-card">
    <div className="section-heading"><div><p className="eyebrow">YOUR BAG</p><h2>Cart {cart.items.length > 0 && <span className="count-pill">{cart.items.length}</span>}</h2></div></div>
    {!cart.items.length ? <div className="empty-state"><span className="empty-icon">♡</span><h3>Your cart is waiting</h3><p className="muted">Add a dish from a restaurant or ask Genie to find one.</p></div> :
      <><p className="muted">From {cart.items[0].restaurant_name}</p><div className="cart-items">{cart.items.map((item) => <div className="cart-item" key={item.dish_id}><div><strong>{item.name}</strong><p className="muted">₹{item.price} each</p></div><div className="quantity"><button aria-label={`Remove one ${item.name}`} onClick={() => void update(item.dish_id, item.quantity - 1)}>−</button><span>{item.quantity}</span><button aria-label={`Add one ${item.name}`} onClick={() => void update(item.dish_id, item.quantity + 1)}>+</button></div><strong>₹{item.price * item.quantity}</strong></div>)}</div>
      <div className="cart-total"><span>Total</span><strong>₹{cart.total}</strong></div>
      {!preview ? <button className="primary full" disabled={busy || !cart.items[0].is_open} onClick={() => void makePreview()}>{busy ? "Preparing preview…" : cart.items[0].is_open ? "Review order" : "Restaurant is closed"}</button> :
        <div className="preview-box"><p className="eyebrow">ORDER PREVIEW</p><div className="preview-items">{preview.items.map((item) => <div key={item.name}><span>{item.quantity} × {item.name}</span><span>₹{item.unitPrice * item.quantity}</span></div>)}</div><div className="preview-total"><span>Total · ETA about {preview.etaMinutes} min</span><strong>₹{preview.total}</strong></div>
          {preview.requiresHighValueConfirmation && <label className="confirm-check"><input type="checkbox" checked={highValueConfirmed} onChange={(event) => setHighValueConfirmed(event.target.checked)} />I explicitly confirm this total above ₹2,000.</label>}
          <button className="primary full" disabled={busy || (preview.requiresHighValueConfirmation && !highValueConfirmed)} onClick={() => void place()}>{busy ? "Placing order…" : "Confirm and place order"}</button>
          <button className="text-button full" onClick={() => setPreview(null)}>Edit cart</button>
        </div>}
      </>}
  </section>;
}
