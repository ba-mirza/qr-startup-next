import type { BillingResource } from "@/shared/config/billing";

import type { Plan } from "./types";

// Ключ лимита в формах: "<module>:<resource>".
export const limitKey = (limit: { module: string; resource: BillingResource }) =>
  `${limit.module}:${limit.resource}`;

export type LimitQuantities = Record<string, number>;

// Как billing_period_price в базе: тариф плюс единицы сверх включённого.
export const periodPrice = (plan: Plan, quantities: LimitQuantities) =>
  plan.price +
  plan.unitPrice *
    plan.limits.reduce(
      (sum, limit) =>
        sum + Math.max((quantities[limitKey(limit)] ?? limit.included) - limit.included, 0),
      0,
    );

// Как billing_change_limits: докупка — единицы сверх текущих по цене за период.
export const addonPrice = (plan: Plan, current: LimitQuantities, next: LimitQuantities) =>
  plan.unitPrice *
  plan.limits.reduce((sum, limit) => {
    const key = limitKey(limit);
    return sum + Math.max((next[key] ?? 0) - (current[key] ?? 0), 0);
  }, 0);

export const isCurrentPeriod = (periodEnd: string | null) =>
  periodEnd !== null && new Date(periodEnd).getTime() > Date.now();
