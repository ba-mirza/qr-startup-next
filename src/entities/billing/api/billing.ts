import type { Supabase } from "@/shared/api/supabase";
import { isModuleKey } from "@/shared/config/module-keys";

import type { CheckoutInvoice, Invoice, LimitInput, Plan, Subscription } from "../model/types";

export type BillingErrorKey =
  | "forbidden"
  | "planNotAvailable"
  | "alreadySubscribed"
  | "invalidLimits"
  | "subscriptionInactive"
  | "unavailable"
  | "providerFailed"
  | "unknown";

const BILLING_ERRORS: Record<string, BillingErrorKey> = {
  forbidden: "forbidden",
  plan_not_available: "planNotAvailable",
  already_subscribed: "alreadySubscribed",
  invalid_limits: "invalidLimits",
  subscription_inactive: "subscriptionInactive",
};

export class BillingError extends Error {
  constructor(readonly key: BillingErrorKey) {
    super(key);
  }
}

const toBillingError = (error: { message: string; code?: string }) =>
  new BillingError(
    BILLING_ERRORS[error.message] ?? (error.code === "42501" ? "forbidden" : "unknown"),
  );

const toCheckout = (data: { invoice_id: string | null; amount: number }): CheckoutInvoice => ({
  invoiceId: data.invoice_id,
  amount: data.amount,
});

export const billingApi = {
  // Тарифы в продаже. Модуль, о котором фронт не знает, — тариф не показываем.
  plans: async (client: Supabase): Promise<Plan[]> => {
    const [plans, modules, limits] = await Promise.all([
      client.from("billing_plans").select("*").eq("is_active", true).order("sort_order"),
      client.from("billing_plan_modules").select("*"),
      client.from("billing_plan_limits").select("*").order("module").order("resource"),
    ]);
    if (plans.error) throw toBillingError(plans.error);
    if (modules.error) throw toBillingError(modules.error);
    if (limits.error) throw toBillingError(limits.error);

    return plans.data.flatMap((plan) => {
      const planModules = modules.data
        .filter((row) => row.plan_key === plan.key)
        .map((row) => row.module);
      if (planModules.length === 0 || !planModules.every(isModuleKey)) return [];
      return [
        {
          key: plan.key,
          kind: plan.kind,
          price: plan.price,
          periodMonths: plan.period_months,
          unitPrice: Math.ceil((plan.price * Number(plan.addon_percent)) / 100),
          modules: planModules,
          limits: limits.data.flatMap((row) =>
            row.plan_key === plan.key && isModuleKey(row.module)
              ? [
                  {
                    module: row.module,
                    resource: row.resource,
                    included: row.included,
                    maxQuantity: row.max_quantity,
                  },
                ]
              : [],
          ),
        },
      ];
    });
  },

  // Оплаченные подписки (действующие и истёкшие). Неоплаченные и заменённые пакетом скрыты.
  subscriptions: async (client: Supabase, organizationId: string): Promise<Subscription[]> => {
    const { data, error } = await client
      .from("billing_subscriptions")
      .select(
        "id, plan_key, status, auto_renew, current_period_start, current_period_end, card_pan",
      )
      .eq("organization_id", organizationId)
      .eq("status", "active")
      .order("created_at");
    if (error) throw toBillingError(error);
    if (data.length === 0) return [];

    const limits = await client
      .from("billing_subscription_limits")
      .select("*")
      .in(
        "subscription_id",
        data.map((row) => row.id),
      );
    if (limits.error) throw toBillingError(limits.error);

    return data.map((row) => ({
      id: row.id,
      planKey: row.plan_key,
      status: row.status,
      autoRenew: row.auto_renew,
      periodStart: row.current_period_start,
      periodEnd: row.current_period_end,
      cardPan: row.card_pan,
      limits: limits.data.flatMap((limit) =>
        limit.subscription_id === row.id && isModuleKey(limit.module)
          ? [
              {
                module: limit.module,
                resource: limit.resource,
                quantity: limit.quantity,
                renewalQuantity: limit.renewal_quantity,
              },
            ]
          : [],
      ),
    }));
  },

  invoices: async (client: Supabase, organizationId: string): Promise<Invoice[]> => {
    const [invoices, subscriptions] = await Promise.all([
      client
        .from("billing_invoices")
        .select("*")
        .eq("organization_id", organizationId)
        .neq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(100),
      client.from("billing_subscriptions").select("id, plan_key").eq("organization_id", organizationId),
    ]);
    if (invoices.error) throw toBillingError(invoices.error);
    if (subscriptions.error) throw toBillingError(subscriptions.error);

    return invoices.data.map((row) => ({
      id: row.id,
      planKey: subscriptions.data.find((item) => item.id === row.subscription_id)?.plan_key ?? null,
      kind: row.kind,
      status: row.status,
      amount: row.amount,
      cardPan: row.card_pan,
      periodStart: row.period_start,
      periodEnd: row.period_end,
      paidAt: row.paid_at,
      createdAt: row.created_at,
    }));
  },

  // Счёт для страницы оплаты: читает только владелец (RLS).
  invoice: async (client: Supabase, invoiceId: string) => {
    const { data, error } = await client
      .from("billing_invoices")
      .select("id, organization_id, subscription_id, kind, status, amount")
      .eq("id", invoiceId)
      .maybeSingle();
    if (error) throw toBillingError(error);
    return data;
  },

  setAutoRenew: async (client: Supabase, subscriptionId: string, autoRenew: boolean) => {
    const { error } = await client
      .from("billing_subscriptions")
      .update({ auto_renew: autoRenew })
      .eq("id", subscriptionId);
    if (error) throw toBillingError(error);
  },

  // Сумму считает база по тарифу и лимитам — из браузера приходят только количества.
  checkout: async (
    client: Supabase,
    organizationId: string,
    planKey: string,
    limits: LimitInput[],
    provider: string,
  ): Promise<CheckoutInvoice> => {
    const { data, error } = await client.rpc("billing_checkout", {
      p_organization_id: organizationId,
      p_plan_key: planKey,
      p_limits: limits,
      p_provider: provider,
    });
    if (error) throw toBillingError(error);
    return toCheckout(data);
  },

  changeLimits: async (
    client: Supabase,
    subscriptionId: string,
    limits: LimitInput[],
    provider: string,
  ): Promise<CheckoutInvoice> => {
    const { data, error } = await client.rpc("billing_change_limits", {
      p_subscription_id: subscriptionId,
      p_limits: limits,
      p_provider: provider,
    });
    if (error) throw toBillingError(error);
    return toCheckout(data);
  },

  // Только для обработчика уведомлений провайдера: секрет есть лишь на сервере.
  applyPayment: async (
    client: Supabase,
    secret: string,
    payment: {
      invoiceId: string;
      success: boolean;
      paymentId: string | null;
      cardPan: string | null;
      cardToken: string | null;
    },
  ) => {
    const { data, error } = await client.rpc("billing_apply_payment", {
      p_secret: secret,
      p_invoice_id: payment.invoiceId,
      p_success: payment.success,
      p_provider_payment_id: payment.paymentId,
      p_card_pan: payment.cardPan,
      p_card_token: payment.cardToken,
    });
    if (error) throw toBillingError(error);
    return data;
  },
};
