import "dotenv/config";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pool } from "../src/database/pool.js";

type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

const dataset = resolve("data/twiggy_genie_v1");
const restaurants = JSON.parse(await readFile(resolve(dataset, "restaurants.json"), "utf8")) as Restaurant[];
const dishes = JSON.parse(await readFile(resolve(dataset, "dishes.json"), "utf8")) as Dish[];
const schema = await readFile(resolve("src/database/schema.sql"), "utf8");
const client = await pool.connect();

try {
  await client.query("BEGIN");
  await client.query(schema);

  for (const restaurant of restaurants) {
    await client.query(
      `INSERT INTO restaurants (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, city=EXCLUDED.city, cuisine=EXCLUDED.cuisine,
         description=EXCLUDED.description, lat=EXCLUDED.lat, lng=EXCLUDED.lng, rating=EXCLUDED.rating,
         open_hours=EXCLUDED.open_hours, is_open=EXCLUDED.is_open, price_band=EXCLUDED.price_band`,
      [restaurant.id, restaurant.name, restaurant.city, restaurant.cuisine, restaurant.description, restaurant.lat, restaurant.lng, restaurant.rating, restaurant.open_hours, restaurant.is_open, restaurant.price_band],
    );
  }

  for (const dish of dishes) {
    await client.query(
      `INSERT INTO dishes (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET restaurant_id=EXCLUDED.restaurant_id, name=EXCLUDED.name,
         veg_type=EXCLUDED.veg_type, jain_friendly=EXCLUDED.jain_friendly, spice_level=EXCLUDED.spice_level,
         allergens=EXCLUDED.allergens, price=EXCLUDED.price, prep_minutes=EXCLUDED.prep_minutes, rating=EXCLUDED.rating`,
      [dish.id, dish.restaurant_id, dish.name, dish.veg_type, dish.jain_friendly, dish.spice_level, dish.allergens, dish.price, dish.prep_minutes, dish.rating],
    );
  }

  await client.query("COMMIT");
  console.log(`Imported ${restaurants.length} restaurants and ${dishes.length} dishes from ${dataset}`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
