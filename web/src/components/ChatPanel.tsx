import { useRef, useState } from "react";
import { post } from "../api";

type Message = { role: "user" | "assistant"; text: string; preview?: { confirmationId: string; total: number; requiresHighValueConfirmation: boolean; items: Array<{ name: string; quantity: number; unitPrice: number }>; etaMinutes: number } };
type Props = { onCartChanged: () => void; onOrder: (order: unknown) => void; onError: (message: string) => void };

export function ChatPanel({ onCartChanged, onOrder, onError }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  async function send(message = text) {
    const trimmed = message.trim();
    if (!trimmed || busy) return;
    setText("");
    setMessages((current) => [...current, { role: "user", text: trimmed }]);
    setBusy(true);
    onError("");
    try {
      const result = await post<{ reply: string; preview?: Message["preview"]; order?: { id: string; status: string }; toolCalls?: unknown[] }>("/api/agent/chat", { message: trimmed });
      setMessages((current) => [...current, { role: "assistant", text: result.reply, preview: result.preview }]);
      if (result.order) onOrder(result.order);
      onCartChanged();
      requestAnimationFrame(() => bottom.current?.scrollIntoView({ behavior: "smooth" }));
    } catch (error) {
      onError(error instanceof Error ? error.message : "Genie couldn't complete that request.");
      setMessages((current) => [...current, { role: "assistant", text: "I couldn't complete that request. Please check the error above and try again." }]);
    } finally {
      setBusy(false);
    }
  }

  return <section className="chat-card card">
    <div className="chat-heading"><div className="genie-avatar">✦</div><div><h2>Chat with Genie</h2><p className="muted">Your preferences are checked before anything reaches the cart.</p></div><span className="online-dot">●</span></div>
    <div className="chat-messages">
      {!messages.length && <div className="chat-empty"><span className="sparkle">✦</span><h3>What sounds good?</h3><p>Try “spicy vegetarian under ₹300” or “chicken biryani for two”.</p><small>These are suggestions, not demo messages. Genie will search your real menu.</small></div>}
      {messages.map((message, index) => <div className={`message ${message.role}`} key={index}><div className="message-bubble">{message.text}
        {message.preview && <div className="chat-preview"><div className="preview-items">{message.preview.items.map((item) => <div key={item.name}><span>{item.quantity} × {item.name}</span><span>₹{item.unitPrice * item.quantity}</span></div>)}</div><div className="preview-total"><span>Preview · ETA {message.preview.etaMinutes} min</span><strong>₹{message.preview.total}</strong></div><button className="secondary full" onClick={() => void send(message.preview!.requiresHighValueConfirmation ? `I confirm the total of ₹${message.preview!.total}` : "Confirm order")}>{message.preview.requiresHighValueConfirmation ? "Confirm full amount" : "Confirm order"}</button></div>}
      </div></div>)}
      {busy && <div className="typing-indicator"><i></i><i></i><i></i><span>Genie is checking the menu…</span></div>}
      <div ref={bottom} />
    </div>
    <form className="chat-input" onSubmit={(event) => { event.preventDefault(); void send(); }}><input value={text} onChange={(event) => setText(event.target.value)} placeholder="Tell Genie what you're craving…" aria-label="Message Genie" disabled={busy} /><button className="primary" disabled={busy || !text.trim()} aria-label="Send message">↑</button></form>
    <p className="chat-footnote">Genie always shows an order preview and asks before placing it.</p>
  </section>;
}
