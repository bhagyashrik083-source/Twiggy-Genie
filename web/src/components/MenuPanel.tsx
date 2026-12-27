import { useEffect, useState } from "react";
import { api, post } from "../api";
import type { Restaurant } from "./RestaurantList";

type Dish = { id: string; name: string; veg_type: string; jain_friendly: boolean; spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number };
type Props = { restaurant: Restaurant; onBack: () => void; onCartChanged: () => void; onError: (message: string) => void };

export function MenuPanel({ restaurant, onBack, onCartChanged, onError }: Props) {
  const [dishes, setDishes] = useState<Dish[]>([]);
  useEffect(() => {
    api<{ dishes: Dish[] }>(`/api/restaurants/${encodeURIComponent(restaurant.id)}/menu`)
      .then((result) => setDishes(result.dishes))
      .catch((error: unknown) => onError(error instanceof Error ? error.message : "Could not load menu."));
  }, [restaurant.id, onError]);

  async function add(dish: Dish) {
    try {
      await post("/api/cart/items", { dishId: dish.id, quantity: 1 });
      onCartChanged();
      onError("");
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not add that dish.");
    }
  }

  return <section>
    <button className="text-button back-button" onClick={onBack}>← All restaurants</button>
    <div className="menu-heading"><div><p className="eyebrow">{restaurant.cuisine.toUpperCase()} · ★ {Number(restaurant.rating).toFixed(1)}</p><h2>{restaurant.name}</h2><p className="muted">Only dishes that match your saved food preferences are shown.</p></div><span className={restaurant.is_open ? "open" : "closed"}>{restaurant.is_open ? "Accepting orders" : "Closed — orders unavailable"}</span></div>
    <div className="dish-list">{dishes.map((dish) => <article className="dish-row" key={dish.id}>
      <div className={`diet-dot ${dish.veg_type === "veg" ? "veg-dot" : dish.veg_type === "egg" ? "egg-dot" : "nonveg-dot"}`} aria-label={dish.veg_type}></div>
      <div className="dish-copy"><h3>{dish.name}</h3><p className="muted">{dish.prep_minutes} min prep · spice {dish.spice_level}/5 · ★ {Number(dish.rating).toFixed(1)}</p><p className="allergen-line">Allergens: {dish.allergens.length ? dish.allergens.join(", ") : "none listed"}</p></div>
      <div className="dish-buy"><strong>₹{dish.price}</strong><button className="secondary" disabled={!restaurant.is_open} onClick={() => void add(dish)}>Add</button></div>
    </article>)}</div>
  </section>;
}
