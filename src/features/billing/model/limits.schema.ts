import { z } from "zod";

// Количества по ключу "<module>:<resource>". Диапазоны — из тарифа, их же проверяет база.
export const limitsSchema = z.object({
  quantities: z.record(z.string(), z.number().int().nonnegative()),
});

export type LimitsValues = z.infer<typeof limitsSchema>;
