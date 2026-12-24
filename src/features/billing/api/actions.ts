"use server";

import { getTranslations } from "next-intl/server";

import { billingApi, BillingError, type BillingErrorKey, type LimitInput } from "@/entities/billing";
import { createPayment, mockPaymentResult, PaymentProviderError } from "@/shared/api/payments";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { PAYMENT_RESULT_PATH, PaymentProvider, PaymentReturn } from "@/shared/config/billing";
import { getBillingConfig, type BillingConfig } from "@/shared/config/billing-env";
import { isModuleKey } from "@/shared/config/module-keys";

// url = null — платить не нужно (лимиты только уменьшили).
export type BillingActionResult =
  | { ok: true; url: string | null }
  | { ok: false; error: BillingErrorKey };

const toFailure = (error: unknown): BillingActionResult => {
  if (error instanceof BillingError) return { ok: false, error: error.key };
  if (error instanceof PaymentProviderError) return { ok: false, error: "providerFailed" };
  return { ok: false, error: "unknown" };
};

const billingUrl = (config: BillingConfig, slug: string, result: string) =>
  `${config.appUrl}/dashboard/${encodeURIComponent(slug)}/billing?payment=${result}`;

const describe = async (modules: string[]) => {
  const t = await getTranslations("landing.modules");
  const titles = modules.filter(isModuleKey).map((module) => t(`${module}.title`));
  return `KasipQR: ${titles.join(", ")}`;
};

const pay = async (
  config: BillingConfig,
  input: {
    slug: string;
    invoiceId: string;
    amount: number;
    modules: string[];
    recurring: boolean;
  },
) =>
  createPayment(config, {
    invoiceId: input.invoiceId,
    amount: input.amount,
    description: await describe(input.modules),
    successUrl: billingUrl(config, input.slug, PaymentReturn.Success),
    failureUrl: billingUrl(config, input.slug, PaymentReturn.Failed),
    recurring: input.recurring,
  });

const planModules = async (planKey: string) => {
  const client = await createServerSupabase();
  const { data } = await client.from("billing_plan_modules").select("module").eq("plan_key", planKey);
  return (data ?? []).map((row) => row.module);
};

// Оформление подписки: счёт в базе, затем ссылка на оплату у провайдера.
export const startCheckout = async (input: {
  organizationId: string;
  slug: string;
  planKey: string;
  limits: LimitInput[];
}): Promise<BillingActionResult> => {
  const config = getBillingConfig();
  if (!config) return { ok: false, error: "unavailable" };
  try {
    const client = await createServerSupabase();
    const invoice = await billingApi.checkout(
      client,
      input.organizationId,
      input.planKey,
      input.limits,
      config.provider,
    );
    if (!invoice.invoiceId) return { ok: false, error: "unknown" };
    const url = await pay(config, {
      slug: input.slug,
      invoiceId: invoice.invoiceId,
      amount: invoice.amount,
      modules: await planModules(input.planKey),
      recurring: true,
    });
    return { ok: true, url };
  } catch (error) {
    return toFailure(error);
  }
};

// Новые лимиты: уменьшение сохраняется сразу (с продления), увеличение — через оплату.
export const changeLimits = async (input: {
  subscriptionId: string;
  slug: string;
  planKey: string;
  limits: LimitInput[];
}): Promise<BillingActionResult> => {
  const config = getBillingConfig();
  if (!config) return { ok: false, error: "unavailable" };
  try {
    const client = await createServerSupabase();
    const invoice = await billingApi.changeLimits(
      client,
      input.subscriptionId,
      input.limits,
      config.provider,
    );
    if (!invoice.invoiceId) return { ok: true, url: null };
    const url = await pay(config, {
      slug: input.slug,
      invoiceId: invoice.invoiceId,
      amount: invoice.amount,
      modules: await planModules(input.planKey),
      recurring: false,
    });
    return { ok: true, url };
  } catch (error) {
    return toFailure(error);
  }
};

// Тестовая оплата: отправляет на /api/billing/result такое же уведомление, как Freedom Pay.
// Работает, только когда BILLING_PROVIDER=mock.
export const completeMockPayment = async (input: {
  invoiceId: string;
  success: boolean;
}): Promise<BillingActionResult> => {
  const config = getBillingConfig();
  if (config?.provider !== PaymentProvider.Mock) return { ok: false, error: "unavailable" };

  const client = await createServerSupabase();
  // RLS отдаёт счёт только владельцу организации.
  const invoice = await billingApi.invoice(client, input.invoiceId).catch(() => null);
  if (!invoice) return { ok: false, error: "forbidden" };
  const { data: organization } = await client
    .from("organizations")
    .select("slug")
    .eq("id", invoice.organization_id)
    .maybeSingle();
  if (!organization) return { ok: false, error: "forbidden" };

  const params = mockPaymentResult(config, {
    invoiceId: invoice.id,
    amount: invoice.amount,
    success: input.success,
  });
  const response = await fetch(`${config.appUrl}${PAYMENT_RESULT_PATH}`, {
    method: "POST",
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  if (!response.ok) return { ok: false, error: "providerFailed" };

  return {
    ok: true,
    url: billingUrl(
      config,
      organization.slug,
      input.success ? PaymentReturn.Success : PaymentReturn.Failed,
    ),
  };
};
