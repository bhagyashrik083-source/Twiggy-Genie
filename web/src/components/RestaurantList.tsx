import { useEffect, useState } from "react";
import { api, type Profile } from "../api";

export type Restaurant = { id: string; name: string; cuisine: string; rating: number; is_open: boolean; eta_minutes: number; lowest_compatible_price: number; compatible_dish_count: number };
type Props = { profile: Profile; onSelect: (restaurant: Restaurant) => void };
const cuisines = ["", "South Indian", "Chinese", "Biryani", "Street Food", "Healthy", "Desserts", "North Indian", "Seafood"];

export function RestaurantList({ profile, onSelect }: Props) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [cuisine, setCuisine] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const query = new URLSearchParams({ city: profile.city });
    if (cuisine) query.set("cuisine", cuisine);
    if (maxPrice) query.set("maxPrice", maxPrice);
    api<{ restaurants: Restaurant[] }>(`/api/restaurants?${query}`).then((result) => {
      setRestaurants(result.restaurants);
      setError("");
    }).catch((failure: unknown) => setError(failure instanceof Error ? failure.message : "Could not load restaurants."));
  }, [profile.city, profile.diet, profile.allergens.join(","), cuisine, maxPrice]);

  return <section>
    <div className="section-heading"><div><p className="eyebrow">REAL RESTAURANTS · {profile.city.toUpperCase()}</p><h2>Find something lovely</h2></div>
      <div className="filters"><select aria-label="Cuisine" value={cuisine} onChange={(event) => setCuisine(event.target.value)}>{cuisines.map((value) => <option key={value} value={value}>{value || "All cuisines"}</option>)}</select><input aria-label="Maximum dish price" type="number" min="0" placeholder="Max ₹" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} /></div>
    </div>
    {error && <p className="notice error">{error}</p>}
    <div className="restaurant-grid">
      {restaurants.map((restaurant, index) => <button key={restaurant.id} className="restaurant-card" onClick={() => onSelect(restaurant)}>
        <div className={`restaurant-art art-${index % 5}`}><span>{restaurant.cuisine.slice(0, 1)}</span><span className="rating">★ {Number(restaurant.rating).toFixed(1)}</span></div>
        <div className="restaurant-info"><div className="restaurant-title"><h3>{restaurant.name}</h3><span className={restaurant.is_open ? "open" : "closed"}>{restaurant.is_open ? "Open" : "Closed"}</span></div>
          <p className="muted">{restaurant.cuisine} · {restaurant.compatible_dish_count} dishes for you</p>
          <div className="restaurant-meta"><span>⌁ {restaurant.eta_minutes} min</span><span>From ₹{restaurant.lowest_compatible_price}</span></div>
        </div>
      </button>)}
      {!restaurants.length && !error && <p className="muted">No matching restaurants. Try another filter.</p>}
    </div>
  </section>;
}
