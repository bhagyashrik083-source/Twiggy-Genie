import assert from "node:assert/strict";
import test from "node:test";
import { dishAllowed, type DishRow, type Profile } from "../src/modules/guardrails.js";
import { placeOrderSchema } from "../src/modules/commerce/schemas.js";

const dish = (overrides: Partial<DishRow> = {}): DishRow => ({
  id: "D0001",
  restaurant_id: "R001",
  name: "Test dish",
  veg_type: "veg",
  jain_friendly: true,
  allergens: [],
  price: 250,
  prep_minutes: 10,
  ...overrides,
});
const profile = (overrides: Partial<Profile> = {}): Profile => ({
  diet: "veg",
  allergens: [],
  city: "Pune",
  budget: 500,
  ...overrides,
});

test("diet guardrail permits only dishes compatible with each selected diet", () => {
  assert.equal(dishAllowed(dish(), profile({ diet: "veg" })), true);
  assert.equal(dishAllowed(dish({ veg_type: "egg" }), profile({ diet: "veg" })), false);
  assert.equal(dishAllowed(dish({ veg_type: "egg" }), profile({ diet: "eggetarian" })), true);
  assert.equal(dishAllowed(dish({ veg_type: "nonveg" }), profile({ diet: "eggetarian" })), false);
  assert.equal(dishAllowed(dish({ jain_friendly: false }), profile({ diet: "jain" })), false);
});

test("allergen guardrail matches normalized allergen labels", () => {
  assert.equal(dishAllowed(dish({ allergens: ["peanut"] }), profile({ allergens: ["PEANUT"] })), false);
  assert.equal(dishAllowed(dish({ allergens: ["tree_nut"] }), profile({ allergens: ["peanut"] })), true);
});

test("order placement requires an explicit confirmation signal", () => {
  assert.equal(placeOrderSchema.safeParse({ confirmationId: "57d0ece2-793d-43bd-b872-a5cc835960dc" }).success, false);
  assert.equal(placeOrderSchema.safeParse({ confirmationId: "57d0ece2-793d-43bd-b872-a5cc835960dc", confirmed: true }).success, true);
  assert.equal(placeOrderSchema.safeParse({ confirmationId: "57d0ece2-793d-43bd-b872-a5cc835960dc", confirmed: false }).success, false);
});
