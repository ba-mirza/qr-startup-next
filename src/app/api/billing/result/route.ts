import { billingApi } from "@/entities/billing";
import {
  parsePaymentResult,
  paymentResultResponse,
  type PaymentParams,
} from "@/shared/api/payments";
import { createServerSupabase } from "@/shared/api/supabase/server";
import { getBillingConfig } from "@/shared/config/billing-env";

const xml = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "application/xml; charset=utf-8" } });

// Уведомление платёжного провайдера об оплате (Freedom Pay или тестовая оплата).
// Подпись проверяется здесь, счёт применяет billing_apply_payment по общему секрету.
// Ошибка — не 200: провайдер повторит уведомление позже.
export const POST = async (request: Request) => {
  const config = getBillingConfig();
  if (!config) return new Response("Billing is not configured", { status: 404 });

  const form = await request.formData();
  const params: PaymentParams = {};
  form.forEach((value, key) => {
    if (typeof value === "string") params[key] = value;
  });

  const payment = parsePaymentResult(config, params);
  if (!payment) return new Response("Invalid signature", { status: 400 });

  try {
    // Без сессии пользователя: роль anon, права даёт секрет.
    const status = await billingApi.applyPayment(
      await createServerSupabase(),
      config.webhookSecret,
      payment,
    );
    return xml(paymentResultResponse(config, "ok", status));
  } catch {
    return xml(paymentResultResponse(config, "error", "retry"), 500);
  }
};
