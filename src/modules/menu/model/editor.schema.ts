import { z } from "zod";

export const categorySchema = z.object({ name: z.string().trim().min(1, "name").max(100, "name") });
export const itemSchema = categorySchema.extend({
  categoryId: z.uuid("category"),
  price: z.number("price").min(0, "price").max(9999999999.99, "price").multipleOf(0.01, "price"),
  isAvailable: z.boolean(),
});
export type ItemValues = z.infer<typeof itemSchema>;
export type CategoryValues = z.infer<typeof categorySchema>;
