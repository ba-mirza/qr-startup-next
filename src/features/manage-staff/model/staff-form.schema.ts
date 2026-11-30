import { z } from "zod";

// Формат логина — как check в staff_accounts. Сообщения — ключи staff.manager.errors.
export const staffFormSchema = (needsPoint: boolean) =>
  z.object({
    name: z.string().trim().min(1, "nameRequired").max(120, "nameRequired"),
    login: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9][a-z0-9._-]{2,31}$/, "loginFormat"),
    pointId: needsPoint ? z.string().min(1, "pointRequired") : z.string(),
  });

export type StaffFormValues = z.infer<ReturnType<typeof staffFormSchema>>;
