import { z } from "zod";

export const searchRestaurantsSchema = z.object({
  city: z.string().trim().min(1).max(80).optional(),
  cuisine: z.string().trim().min(1).max(80).optional(),
  vegetarian: z.boolean().optional(),
  maxPrice: z.number().int().min(0).optional(),
  minRating: z.number().min(0).max(5).optional(),
  maxEta: z.number().int().positive().max(600).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export const menuSchema = z.object({
  restaurantId: z.string().trim().min(1).max(40),
  maxPrice: z.number().int().min(0).optional(),
});
export const addToCartSchema = z.object({
  dishId: z.string().trim().min(1).max(40),
  quantity: z.number().int().min(1).max(50).default(1),
});
export const updateCartSchema = z.object({
  dishId: z.string().trim().min(1).max(40),
  quantity: z.number().int().min(1).max(50),
});
export const removeCartSchema = z.object({
  dishId: z.string().trim().min(1).max(40),
});
export const placeOrderSchema = z.object({
  confirmationId: z.string().uuid(),
  confirmed: z.literal(true),
  confirmHighValue: z.boolean().default(false),
});
export const trackOrderSchema = z.object({
  orderId: z.string().uuid(),
});
export const cancelOrderSchema = trackOrderSchema;
