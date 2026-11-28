import { z } from "zod";

// option — "<module>:<purpose>" из списка подключённых модулей. Сообщения — ключи dashboard.qr.errors.
export const issueQrSchema = z.object({
  option: z.string().min(1, "purposeRequired"),
  label: z.string().trim().max(60, "labelLong"),
});

export type IssueQrValues = z.infer<typeof issueQrSchema>;

export const toOptionValue = (module: string, purpose: string) => `${module}:${purpose}`;
