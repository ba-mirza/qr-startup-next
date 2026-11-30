import { z } from "zod";

// Сообщения — ключи staff.signInErrors.
export const staffSignInSchema = z.object({
  login: z.string().trim().min(1, "loginRequired"),
  secret: z.string().min(1, "secretRequired"),
});

export type StaffSignInValues = z.infer<typeof staffSignInSchema>;
