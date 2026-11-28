import { z } from "zod";

// Сообщения — ключи dashboard.points.errors.
export const pointFormSchema = z.object({
  name: z.string().trim().min(1, "nameRequired").max(120, "nameRequired"),
  address: z.string().trim().max(200, "addressLong"),
});

export type PointFormValues = z.infer<typeof pointFormSchema>;
