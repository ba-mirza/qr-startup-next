import "server-only";

import { randomBytes } from "node:crypto";

import { PAYMENT_RESULT_PATH, PAYMENT_RESULT_SCRIPT, PaymentProvider } from "@/shared/config/billing";
import type { BillingConfig } from "@/shared/config/billing-env";

import { hasValidSignature, signParams, type PaymentParams } from "./signature";
import { buildXmlResponse, readXmlTag } from "./xml";

export type CreatePaymentInput = {
  invoiceId: string;
  amount: number;
  description: string;
  successUrl: string;
  failureUrl: string;
  // Первая оплата подписки с автопродлением: карту сохраняем для следующих списаний.
  recurring: boolean;
};

export type PaymentResult = {
  invoiceId: string;
  success: boolean;
  paymentId: string | null;
  cardPan: string | null;
  cardToken: string | null;
};

export class PaymentProviderError extends Error {}

const salt = () => randomBytes(8).toString("hex");

// Секрет подписи: у Freedom Pay — ключ мерчанта, у тестовой оплаты — свой секрет приложения.
const signingSecret = (config: BillingConfig) =>
  config.provider === PaymentProvider.Freedom ? config.freedom.secretKey : config.webhookSecret;

const createFreedomPayment = async (
  config: Extract<BillingConfig, { provider: "freedom" }>,
  input: CreatePaymentInput,
): Promise<string> => {
  const script = "init_payment.php";
  const params: PaymentParams = {
    pg_merchant_id: config.freedom.merchantId,
    pg_order_id: input.invoiceId,
    pg_amount: String(input.amount),
    pg_currency: "KZT",
    pg_description: input.description,
    pg_salt: salt(),
    pg_language: "ru",
    pg_result_url: `${config.appUrl}${PAYMENT_RESULT_PATH}`,
    pg_request_method: "POST",
    pg_success_url: input.successUrl,
    pg_failure_url: input.failureUrl,
    ...(config.freedom.testingMode ? { pg_testing_mode: "1" } : {}),
    ...(input.recurring && config.freedom.recurring
      ? { pg_recurring_start: "1", pg_recurring_lifetime: "156" }
      : {}),
  };
  params.pg_sig = signParams(script, params, config.freedom.secretKey);

  const response = await fetch(`${config.freedom.apiUrl}/${script}`, {
    method: "POST",
    body: new URLSearchParams(params),
    cache: "no-store",
  });
  const xml = await response.text();
  const redirectUrl = readXmlTag(xml, "pg_redirect_url");
  if (!response.ok || readXmlTag(xml, "pg_status") !== "ok" || !redirectUrl) {
    throw new PaymentProviderError(
      `Freedom Pay: ${readXmlTag(xml, "pg_error_code") ?? response.status} ${readXmlTag(xml, "pg_error_description") ?? ""}`.trim(),
    );
  }
  return redirectUrl;
};

// Ссылка, куда отправить владельца платить.
export const createPayment = async (
  config: BillingConfig,
  input: CreatePaymentInput,
): Promise<string> =>
  config.provider === PaymentProvider.Freedom
    ? createFreedomPayment(config, input)
    : `${config.appUrl}/billing/mock/${input.invoiceId}`;

// Уведомление провайдера об оплате. null — подпись не сошлась.
export const parsePaymentResult = (
  config: BillingConfig,
  params: PaymentParams,
): PaymentResult | null => {
  if (!params.pg_order_id || !hasValidSignature(PAYMENT_RESULT_SCRIPT, params, signingSecret(config))) {
    return null;
  }
  return {
    invoiceId: params.pg_order_id,
    success: params.pg_result === "1",
    paymentId: params.pg_payment_id || null,
    cardPan: params.pg_card_pan || null,
    // Для автосписания: профиль рекуррентных платежей, если менеджер его включил.
    cardToken: params.pg_recurring_profile_id || params.pg_card_token || null,
  };
};

// Ответ на уведомление: ok — принято, error — повторить позже.
export const paymentResultResponse = (
  config: BillingConfig,
  status: "ok" | "error",
  description: string,
): string => {
  const params: PaymentParams = { pg_status: status, pg_description: description, pg_salt: salt() };
  params.pg_sig = signParams(PAYMENT_RESULT_SCRIPT, params, signingSecret(config));
  return buildXmlResponse(params);
};

// Тестовая оплата: то же уведомление, что прислал бы Freedom Pay, подписанное секретом
// приложения. Уходит на тот же /api/billing/result.
export const mockPaymentResult = (
  config: BillingConfig,
  input: { invoiceId: string; amount: number; success: boolean },
): PaymentParams => {
  const params: PaymentParams = {
    pg_order_id: input.invoiceId,
    pg_payment_id: `mock_${randomBytes(6).toString("hex")}`,
    pg_amount: String(input.amount),
    pg_currency: "KZT",
    pg_result: input.success ? "1" : "0",
    pg_testing_mode: "1",
    pg_salt: salt(),
    ...(input.success
      ? { pg_card_pan: "4400-44XX-XXXX-4443", pg_card_token: `mock_${randomBytes(8).toString("hex")}` }
      : {}),
  };
  params.pg_sig = signParams(PAYMENT_RESULT_SCRIPT, params, config.webhookSecret);
  return params;
};
