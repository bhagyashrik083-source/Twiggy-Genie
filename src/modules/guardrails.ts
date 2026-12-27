import type { PoolClient } from "pg";

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type Profile = {
  diet: Diet;
  allergens: string[];
  city: string;
  budget?: number | null;
};

export type DishRow = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  allergens: string[];
  price: number;
  prep_minutes: number;
  restaurant_open?: boolean;
};

export function dishAllowed(dish: DishRow, profile: Profile): boolean {
  if ((dish.allergens ?? []).some((allergen) => profile.allergens.map((value) => value.toLowerCase()).includes(allergen.toLowerCase()))) {
    return false;
  }

  if (profile.diet === "veg" && dish.veg_type !== "veg") return false;
  if (profile.diet === "jain" && (!dish.jain_friendly || dish.veg_type !== "veg")) return false;
  if (profile.diet === "eggetarian" && dish.veg_type === "nonveg") return false;
  return true;
}

export async function assertDishAllowed(client: PoolClient, dishId: string, profile: Profile): Promise<DishRow> {
  const result = await client.query<DishRow>(
    `SELECT d.id, d.restaurant_id, d.name, d.veg_type, d.jain_friendly, d.allergens, d.price, d.prep_minutes, r.is_open AS restaurant_open
     FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE d.id = $1`,
    [dishId],
  );
  const dish = result.rows[0];
  if (!dish) throw Object.assign(new Error("Dish not found"), { status: 404 });
  if (!dishAllowed(dish, profile)) throw Object.assign(new Error("This dish conflicts with your diet or allergen settings"), { status: 422 });
  return dish;
}

export function profileFromRow(row: { diet: Diet; allergens: string[]; city: string; budget: number | null }): Profile {
  return { diet: row.diet, allergens: row.allergens ?? [], city: row.city, budget: row.budget };
}
