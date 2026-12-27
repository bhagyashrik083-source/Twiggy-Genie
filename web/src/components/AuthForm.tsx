import { useState } from "react";
import { post, setToken, type Profile } from "../api";

type Props = { onLogin: (profile: Profile) => void; onError: (message: string) => void };
const cities = ["Pune", "Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai"];

export function AuthForm({ onLogin, onError }: Props) {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [diet, setDiet] = useState<Profile["diet"]>("veg");
  const [city, setCity] = useState("Pune");
  const [allergens, setAllergens] = useState("");
  const [budget, setBudget] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    onError("");
    try {
      const profile = { diet, city, allergens: allergens.split(",").map((value) => value.trim()).filter(Boolean), budget: budget ? Number(budget) : null };
      const result = await post<{ token: string; user: Profile }>("/api/auth/" + (signup ? "signup" : "login"), signup
        ? { email, password, profile }
        : { email, password });
      setToken(result.token);
      onLogin(result.user);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark">tg</div>
        <p className="eyebrow">YOUR FOOD, YOUR WAY</p>
        <h1>Meet Twiggy Genie</h1>
        <p className="muted">A thoughtful food-ordering assistant that respects your preferences.</p>
        <form onSubmit={submit} className="stack">
          <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password<input type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 10 : 1} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {signup && <>
            <label>City<select value={city} onChange={(event) => setCity(event.target.value)}>{cities.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label>Diet<select value={diet} onChange={(event) => setDiet(event.target.value as Profile["diet"])}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non-vegetarian</option></select></label>
            <label>Allergens <span className="muted">(comma separated)</span><input value={allergens} onChange={(event) => setAllergens(event.target.value)} placeholder="peanut, dairy" /></label>
            <label>Default budget (₹)<input type="number" min="0" value={budget} onChange={(event) => setBudget(event.target.value)} placeholder="Optional" /></label>
          </>}
          <button className="primary full" disabled={busy}>{busy ? "One moment…" : signup ? "Create account" : "Sign in"}</button>
        </form>
        <button className="text-button" onClick={() => setSignup(!signup)}>{signup ? "Already have an account? Sign in" : "New to Twiggy Genie? Create an account"}</button>
      </section>
    </main>
  );
}
