import type { ValueOf } from "@/shared/lib/types";

// Сколько QR одного вида на точке.
// Single — один (отметка сотрудников): без подписи, с перевыпуском.
// Many — сколько угодно с подписями (столы в меню).
export const QrPerPoint = {
  Single: "single",
  Many: "many",
} as const;

export type QrPerPoint = ValueOf<typeof QrPerPoint>;
