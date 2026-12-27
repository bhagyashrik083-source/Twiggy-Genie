import { Router, type Request } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { z } from "zod";
import { addToCart, cancelOrder, clearCart, getMenu, listOrders, placeOrder, previewOrder, searchRestaurants, trackOrder, updateCartItem, viewCart } from "./service.js";
import { addToCartSchema, menuSchema, placeOrderSchema, removeCartSchema, searchRestaurantsSchema, trackOrderSchema, updateCartSchema } from "./schemas.js";

function parseQuery(req: Request, schema: typeof searchRestaurantsSchema) {
  const query = req.query;
  const optionalNumber = (key: string) => query[key] === undefined ? undefined : Number(query[key]);
  const vegetarian = query.vegetarian === undefined ? undefined : query.vegetarian === "true";
  return schema.safeParse({
    city: query.city,
    cuisine: query.cuisine,
    vegetarian,
    maxPrice: optionalNumber("maxPrice"),
    minRating: optionalNumber("minRating"),
    maxEta: optionalNumber("maxEta"),
    lat: optionalNumber("lat"),
    lng: optionalNumber("lng"),
  });
}

export const commerceRouter = Router();
commerceRouter.use(requireAuth);

commerceRouter.get("/restaurants", async (req, res, next) => {
  const parsed = parseQuery(req, searchRestaurantsSchema);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid restaurant filters", details: parsed.error.issues });
    return;
  }
  try {
    res.json({ restaurants: await searchRestaurants(req.user!, parsed.data) });
  } catch (error) {
    next(error);
  }
});

commerceRouter.get("/restaurants/:id/menu", async (req, res, next) => {
  const parsed = menuSchema.safeParse({ restaurantId: req.params.id, maxPrice: req.query.maxPrice === undefined ? undefined : Number(req.query.maxPrice) });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid menu request", details: parsed.error.issues });
    return;
  }
  try {
    res.json(await getMenu(req.user!, parsed.data.restaurantId, parsed.data.maxPrice));
  } catch (error) {
    next(error);
  }
});

commerceRouter.get("/cart", async (req, res, next) => {
  try {
    res.json(await viewCart(req.user!));
  } catch (error) {
    next(error);
  }
});

commerceRouter.post("/cart/items", async (req, res, next) => {
  const parsed = addToCartSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid cart item", details: parsed.error.issues });
    return;
  }
  try {
    res.status(201).json(await addToCart(req.user!, parsed.data.dishId, parsed.data.quantity));
  } catch (error) {
    next(error);
  }
});

commerceRouter.patch("/cart/items/:dishId", async (req, res, next) => {
  const parsed = updateCartSchema.safeParse({ dishId: req.params.dishId, quantity: req.body?.quantity });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid cart update", details: parsed.error.issues });
    return;
  }
  try {
    res.json(await updateCartItem(req.user!, parsed.data.dishId, parsed.data.quantity));
  } catch (error) {
    next(error);
  }
});

commerceRouter.delete("/cart/items/:dishId", async (req, res, next) => {
  const parsed = removeCartSchema.safeParse({ dishId: req.params.dishId });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid dish id", details: parsed.error.issues });
    return;
  }
  try {
    res.json(await updateCartItem(req.user!, parsed.data.dishId, null));
  } catch (error) {
    next(error);
  }
});

commerceRouter.delete("/cart", async (req, res, next) => {
  try {
    res.json(await clearCart(req.user!));
  } catch (error) {
    next(error);
  }
});

commerceRouter.post("/orders/preview", async (req, res, next) => {
  if (req.body && Object.keys(req.body).length) {
    const invalid = z.object({}).safeParse(req.body);
    if (!invalid.success) {
      res.status(400).json({ error: "Preview takes no input" });
      return;
    }
  }
  try {
    res.json(await previewOrder(req.user!));
  } catch (error) {
    next(error);
  }
});

commerceRouter.post("/orders", async (req, res, next) => {
  const parsed = placeOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid order confirmation", details: parsed.error.issues });
    return;
  }
  try {
    res.status(201).json(await placeOrder(req.user!, parsed.data.confirmationId, parsed.data.confirmed, parsed.data.confirmHighValue));
  } catch (error) {
    next(error);
  }
});

commerceRouter.get("/orders", async (req, res, next) => {
  try {
    res.json({ orders: await listOrders(req.user!) });
  } catch (error) {
    next(error);
  }
});

commerceRouter.get("/orders/:orderId", async (req, res, next) => {
  const parsed = trackOrderSchema.safeParse({ orderId: req.params.orderId });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid order id" });
    return;
  }
  try {
    res.json(await trackOrder(req.user!, parsed.data.orderId));
  } catch (error) {
    next(error);
  }
});

commerceRouter.post("/orders/:orderId/cancel", async (req, res, next) => {
  const parsed = trackOrderSchema.safeParse({ orderId: req.params.orderId });
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid order id" });
    return;
  }
  try {
    res.json(await cancelOrder(req.user!, parsed.data.orderId));
  } catch (error) {
    next(error);
  }
});
