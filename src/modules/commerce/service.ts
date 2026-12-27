import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../../database/pool.js";
import type { AuthUser } from "../../middleware/auth.js";
import { assertDishAllowed, dishAllowed, profileFromRow, type DishRow } from "../guardrails.js";

export type RestaurantSearch = {
  city?: string;
  cuisine?: string;
  vegetarian?: boolean;
  maxPrice?: number;
  minRating?: number;
  maxEta?: number;
  lat?: number;
  lng?: number;
};

function profile(user: AuthUser) {
  return profileFromRow(user);
}

function travelMinutes(lat?: number, lng?: number, restaurantLat?: number, restaurantLng?: number): number {
  if (lat === undefined || lng === undefined || restaurantLat === undefined || restaurantLng === undefined) return 15;
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(restaurantLat - lat);
  const dLng = radians(restaurantLng - lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat)) * Math.cos(radians(restaurantLat)) * Math.sin(dLng / 2) ** 2;
  return Math.max(8, Math.ceil(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) / 25 * 60));
}

export async function searchRestaurants(user: AuthUser, filters: RestaurantSearch = {}) {
  const result = await pool.query(
    `SELECT r.*, d.id AS dish_id, d.name AS dish_name, d.veg_type, d.jain_friendly, d.allergens,
            d.price AS dish_price, d.prep_minutes
     FROM restaurants r LEFT JOIN dishes d ON d.restaurant_id = r.id
     WHERE lower(r.city) = lower($1)
       AND ($2::text IS NULL OR lower(r.cuisine) = lower($2))
       AND ($3::numeric IS NULL OR r.rating >= $3)
     ORDER BY r.rating DESC, r.name`,
    [filters.city ?? user.city, filters.cuisine ?? null, filters.minRating ?? null],
  );
  const grouped = new Map<string, { restaurant: Record<string, unknown>; dishes: DishRow[] }>();
  for (const row of result.rows) {
    let group = grouped.get(row.id);
    if (!group) {
      const { dish_id: _dishId, dish_name: _dishName, veg_type: _vegType, jain_friendly: _jain, allergens: _allergens, dish_price: _price, prep_minutes: _prep, ...restaurant } = row;
      group = { restaurant, dishes: [] };
      grouped.set(row.id, group);
    }
    if (row.dish_id) {
      group.dishes.push({
        id: row.dish_id,
        restaurant_id: row.id,
        name: row.dish_name,
        veg_type: row.veg_type,
        jain_friendly: row.jain_friendly,
        allergens: row.allergens,
        price: row.dish_price,
        prep_minutes: row.prep_minutes,
      });
    }
  }
  return [...grouped.values()].flatMap(({ restaurant, dishes }) => {
    const compatible = dishes.filter((dish) => dishAllowed(dish, profile(user)) &&
      (filters.vegetarian !== true || dish.veg_type === "veg") &&
      (filters.maxPrice === undefined || dish.price <= filters.maxPrice));
    if (compatible.length === 0) return [];
    const eta = Math.min(...compatible.map((dish) => dish.prep_minutes)) +
      travelMinutes(filters.lat, filters.lng, Number(restaurant.lat), Number(restaurant.lng));
    if (filters.maxEta !== undefined && eta > filters.maxEta) return [];
    return [{
      ...restaurant,
      description: restaurant.description,
      compatible_dish_count: compatible.length,
      lowest_compatible_price: Math.min(...compatible.map((dish) => dish.price)),
      eta_minutes: eta,
    }];
  });
}

export async function getMenu(user: AuthUser, restaurantId: string, maxPrice?: number) {
  const restaurantResult = await pool.query("SELECT * FROM restaurants WHERE id = $1", [restaurantId]);
  const restaurant = restaurantResult.rows[0];
  if (!restaurant) throw Object.assign(new Error("Restaurant not found"), { status: 404 });
  const dishesResult = await pool.query(
    "SELECT id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating FROM dishes WHERE restaurant_id = $1 ORDER BY rating DESC, name",
    [restaurantId],
  );
  const dishes = dishesResult.rows.filter((dish) =>
    dishAllowed(dish, profile(user)) && (maxPrice === undefined || dish.price <= maxPrice),
  );
  return { restaurant, dishes };
}

export async function viewCart(user: AuthUser) {
  const result = await pool.query(
    `SELECT c.dish_id, c.quantity, d.name, d.price, d.veg_type, d.jain_friendly, d.allergens, d.prep_minutes,
            d.restaurant_id, r.name AS restaurant_name, r.is_open
     FROM cart_items c JOIN dishes d ON d.id = c.dish_id JOIN restaurants r ON r.id = d.restaurant_id
     WHERE c.user_id = $1 ORDER BY d.name`,
    [user.id],
  );
  const items = result.rows;
  return {
    items,
    total: items.reduce((sum: number, item: { price: number; quantity: number }) => sum + item.price * item.quantity, 0),
    restaurant: items[0] ? { id: items[0].restaurant_id, name: items[0].restaurant_name, is_open: items[0].is_open } : null,
  };
}

export async function addToCart(user: AuthUser, dishId: string, quantity: number) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    const dish = await assertDishAllowed(client, dishId, profile(user));
    if (!dish.restaurant_open) throw Object.assign(new Error("This restaurant is closed and cannot accept orders"), { status: 409 });
    const existing = await client.query(
      `SELECT c.dish_id, c.quantity, d.restaurant_id FROM cart_items c JOIN dishes d ON d.id=c.dish_id WHERE c.user_id=$1 FOR UPDATE OF c`,
      [user.id],
    );
    if (existing.rows.some((item) => item.restaurant_id !== dish.restaurant_id)) {
      throw Object.assign(new Error("A cart can contain dishes from only one restaurant; remove the current items first"), { status: 409 });
    }
    const currentQuantity = Number(existing.rows.find((item) => item.dish_id === dishId)?.quantity ?? 0);
    if (currentQuantity + quantity > 50) throw Object.assign(new Error("Maximum quantity per dish is 50"), { status: 422 });
    await client.query(
      `INSERT INTO cart_items (user_id, dish_id, quantity) VALUES ($1,$2,$3)
       ON CONFLICT (user_id,dish_id) DO UPDATE SET quantity=cart_items.quantity + EXCLUDED.quantity, updated_at=now()`,
      [user.id, dishId, quantity],
    );
    await client.query("COMMIT");
    return viewCart(user);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateCartItem(user: AuthUser, dishId: string, quantity: number | null) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    const result = await client.query("SELECT quantity FROM cart_items WHERE user_id=$1 AND dish_id=$2 FOR UPDATE", [user.id, dishId]);
    if (!result.rows[0]) throw Object.assign(new Error("Cart item not found"), { status: 404 });
    if (quantity === null) {
      await client.query("DELETE FROM cart_items WHERE user_id=$1 AND dish_id=$2", [user.id, dishId]);
    } else {
      await assertDishAllowed(client, dishId, profile(user));
      if (quantity > 50) throw Object.assign(new Error("Maximum quantity per dish is 50"), { status: 422 });
      await client.query("UPDATE cart_items SET quantity=$3, updated_at=now() WHERE user_id=$1 AND dish_id=$2", [user.id, dishId, quantity]);
    }
    await client.query("COMMIT");
    return viewCart(user);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function clearCart(user: AuthUser) {
  await pool.query("DELETE FROM cart_items WHERE user_id=$1", [user.id]);
  return viewCart(user);
}

export async function previewOrder(user: AuthUser) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    const result = await client.query(
      `SELECT c.dish_id, c.quantity, d.name, d.price, d.prep_minutes, d.restaurant_id,
              d.veg_type, d.jain_friendly, d.allergens, r.is_open, r.name AS restaurant_name
       FROM cart_items c JOIN dishes d ON d.id=c.dish_id JOIN restaurants r ON r.id=d.restaurant_id
       WHERE c.user_id=$1 ORDER BY d.id`,
      [user.id],
    );
    if (!result.rows.length) throw Object.assign(new Error("Your cart is empty"), { status: 422 });
    const first = result.rows[0];
    if (!first.is_open) throw Object.assign(new Error("This restaurant is closed and cannot accept orders"), { status: 409 });
    if (result.rows.some((item) => item.restaurant_id !== first.restaurant_id)) {
      throw Object.assign(new Error("Cart items must all belong to one restaurant"), { status: 409 });
    }
    for (const item of result.rows) {
      if (!dishAllowed(item, profile(user))) throw Object.assign(new Error(`Cart item ${item.name} conflicts with your diet or allergen settings`), { status: 422 });
    }
    const items = result.rows.map((item) => ({ dishId: item.dish_id, name: item.name, unitPrice: Number(item.price), quantity: Number(item.quantity), prepMinutes: Number(item.prep_minutes) }));
    const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const confirmationId = randomUUID();
    await client.query(
      `INSERT INTO order_confirmations (id, user_id, cart_snapshot, total, expires_at)
       VALUES ($1,$2,$3,$4,now() + interval '10 minutes')`,
      [confirmationId, user.id, JSON.stringify({ restaurantId: first.restaurant_id, restaurantName: first.restaurant_name, items }), total],
    );
    await client.query("COMMIT");
    return {
      confirmationId,
      expiresInSeconds: 600,
      restaurant: { id: first.restaurant_id, name: first.restaurant_name },
      items,
      total,
      requiresHighValueConfirmation: total > 2000,
      etaMinutes: Math.max(...items.map((item) => item.prepMinutes)) + 15,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function placeOrder(user: AuthUser, confirmationId: string, confirmed: boolean, confirmHighValue = false) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [user.id]);
    const result = await client.query(
      "SELECT * FROM order_confirmations WHERE id=$1 AND user_id=$2 AND expires_at>now() AND used_at IS NULL FOR UPDATE",
      [confirmationId, user.id],
    );
    const confirmation = result.rows[0];
    if (!confirmation) throw Object.assign(new Error("Confirmation is invalid, expired, already used, or belongs to another user"), { status: 409 });
    if (!confirmed) throw Object.assign(new Error("Explicit user confirmation is required before placing an order"), { status: 409 });
    if (Number(confirmation.total) > 2000 && !confirmHighValue) {
      throw Object.assign(new Error("Explicit confirmation is required for orders above ₹2,000"), { status: 409 });
    }
    const snapshot = confirmation.cart_snapshot as { restaurantId: string; restaurantName: string; items: Array<{ dishId: string; name: string; unitPrice: number; quantity: number; prepMinutes: number }> };
    const current = await client.query(
      `SELECT c.dish_id, c.quantity, d.price, d.name, d.restaurant_id, d.veg_type, d.jain_friendly, d.allergens, d.prep_minutes, r.is_open
       FROM cart_items c JOIN dishes d ON d.id=c.dish_id JOIN restaurants r ON r.id=d.restaurant_id
       WHERE c.user_id=$1 ORDER BY d.id`,
      [user.id],
    );
    if (!current.rows.length || current.rows.some((item) => !item.is_open || !dishAllowed(item, profile(user)))) {
      throw Object.assign(new Error("The cart is no longer orderable; review your cart and preview again"), { status: 409 });
    }
    const actual = current.rows.map((item) => `${item.dish_id}:${item.quantity}:${item.price}`).join("|");
    const expected = [...snapshot.items].sort((a, b) => a.dishId.localeCompare(b.dishId)).map((item) => `${item.dishId}:${item.quantity}:${item.unitPrice}`).join("|");
    if (actual !== expected) throw Object.assign(new Error("Your cart changed after preview; create a new order preview"), { status: 409 });
    const orderId = randomUUID();
    const etaMinutes = Math.max(...snapshot.items.map((item) => item.prepMinutes)) + 15;
    await client.query(
      "INSERT INTO orders (id,user_id,restaurant_id,status,total,eta_minutes) VALUES ($1,$2,$3,'PLACED',$4,$5)",
      [orderId, user.id, snapshot.restaurantId, confirmation.total, etaMinutes],
    );
    for (const item of snapshot.items) {
      await client.query(
        "INSERT INTO order_items (order_id,dish_id,dish_name,unit_price,quantity) VALUES ($1,$2,$3,$4,$5)",
        [orderId, item.dishId, item.name, item.unitPrice, item.quantity],
      );
    }
    await client.query("UPDATE order_confirmations SET used_at=now() WHERE id=$1", [confirmationId]);
    await client.query("DELETE FROM cart_items WHERE user_id=$1", [user.id]);
    await client.query("COMMIT");
    return trackOrder(user, orderId);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const lifecycleSeconds = [
  { seconds: 0, status: "PLACED" },
  { seconds: 10, status: "ACCEPTED" },
  { seconds: 30, status: "PREPARING" },
  { seconds: 60, status: "OUT_FOR_DELIVERY" },
  { seconds: 120, status: "DELIVERED" },
] as const;

export async function trackOrder(user: AuthUser, orderId: string) {
  const current = await pool.query("SELECT status, created_at FROM orders WHERE id=$1 AND user_id=$2", [orderId, user.id]);
  if (!current.rows[0]) throw Object.assign(new Error("Order not found"), { status: 404 });
  if (current.rows[0].status !== "CANCELLED") {
    const elapsed = (Date.now() - new Date(current.rows[0].created_at).getTime()) / 1000;
    const status = [...lifecycleSeconds].reverse().find((step) => elapsed >= step.seconds)!.status;
    await pool.query("UPDATE orders SET status=$3, updated_at=now() WHERE id=$1 AND user_id=$2 AND status<>'CANCELLED'", [orderId, user.id, status]);
  }
  const result = await pool.query(
    `SELECT o.id, o.restaurant_id, r.name AS restaurant_name, o.status, o.total, o.eta_minutes, o.created_at, o.updated_at,
            json_agg(json_build_object('dishId', i.dish_id, 'name', i.dish_name, 'unitPrice', i.unit_price, 'quantity', i.quantity)
                     ORDER BY i.dish_name) AS items
     FROM orders o JOIN restaurants r ON r.id=o.restaurant_id JOIN order_items i ON i.order_id=o.id
     WHERE o.id=$1 AND o.user_id=$2 GROUP BY o.id,r.name`,
    [orderId, user.id],
  );
  return result.rows[0];
}

export async function listOrders(user: AuthUser) {
  const result = await pool.query("SELECT id FROM orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [user.id]);
  const orders = [];
  for (const row of result.rows) orders.push(await trackOrder(user, row.id));
  return orders;
}

export async function cancelOrder(user: AuthUser, orderId: string) {
  const result = await pool.query(
    `UPDATE orders SET status='CANCELLED', updated_at=now()
     WHERE id=$1 AND user_id=$2 AND status IN ('PLACED','ACCEPTED') RETURNING id`,
    [orderId, user.id],
  );
  if (!result.rows[0]) {
    const exists = await pool.query("SELECT id FROM orders WHERE id=$1 AND user_id=$2", [orderId, user.id]);
    if (!exists.rows[0]) throw Object.assign(new Error("Order not found"), { status: 404 });
    throw Object.assign(new Error("Only placed or accepted orders can be cancelled"), { status: 409 });
  }
  return trackOrder(user, orderId);
}
