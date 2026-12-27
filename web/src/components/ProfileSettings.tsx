import { useState } from "react";
import { api, type Profile } from "../api";

type Props = { profile: Profile; onSaved: (profile: Profile) => void };
const cities = ["Pune", "Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai"];

export function ProfileSettings({ profile, onSaved }: Props) {
  const [diet, setDiet] = useState(profile.diet);
  const [city, setCity] = useState(profile.city);
  const [allergens, setAllergens] = useState(profile.allergens.join(", "));
  const [budget, setBudget] = useState(profile.budget?.toString() ?? "");
  const [message, setMessage] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const updated: Profile = { diet, city, allergens: allergens.split(",").map((value) => value.trim()).filter(Boolean), budget: budget ? Number(budget) : null };
    try {
      const result = await api<{ user: Profile }>("/api/auth/me", { method: "PATCH", body: JSON.stringify(updated) });
      onSaved(result.user);
      setMessage("Preferences saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save preferences.");
    }
  }

  return <section className="card profile-card">
    <div><p className="eyebrow">YOUR PROFILE</p><h2>Food preferences</h2><p className="muted">These settings are enforced for every menu, cart, and order.</p></div>
    <form className="profile-grid" onSubmit={save}>
      <label>City<select value={city} onChange={(event) => setCity(event.target.value)}>{cities.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Diet<select value={diet} onChange={(event) => setDiet(event.target.value as Profile["diet"])}><option value="veg">Vegetarian</option><option value="jain">Jain</option><option value="eggetarian">Eggetarian</option><option value="nonveg">Non-vegetarian</option></select></label>
      <label>Allergens<input value={allergens} onChange={(event) => setAllergens(event.target.value)} placeholder="peanut, dairy" /></label>
      <label>Default budget (₹)<input type="number" min="0" value={budget} onChange={(event) => setBudget(event.target.value)} /></label>
      <div className="profile-actions"><button className="primary">Save preferences</button><span className="muted">{message}</span></div>
    </form>
  </section>;
}
