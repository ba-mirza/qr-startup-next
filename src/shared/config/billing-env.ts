import "server-only";

import { PaymentProvider } from "./billing";

export type FreedomConfig = {
  merchantId: string;
  secretKey: string;
  apiUrl: string;
  // Тестовые платежи у мерчанта в боевом режиме (pg_testing_mode).
  testingMode: boolean;
  // Автосписание включает менеджер Freedom Pay; до этого pg_recurring_start не передаём.
  recurring: boolean;
};

export type BillingConfig = {
  appUrl: string;
  webhookSecret: string;
} & (
  | { provider: typeof PaymentProvider.Mock }
  | { provider: typeof PaymentProvider.Freedom; freedom: FreedomConfig }
);

// Секреты оплаты — только на сервере. Без настроек оплата недоступна, остальное работает.
export const getBillingConfig = (): BillingConfig | null => {
  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  const webhookSecret = process.env.BILLING_WEBHOOK_SECRET;
  if (!appUrl || !webhookSecret) return null;

  if (process.env.BILLING_PROVIDER === PaymentProvider.Mock) {
    return { provider: PaymentProvider.Mock, appUrl, webhookSecret };
  }
  if (process.env.BILLING_PROVIDER === PaymentProvider.Freedom) {
    const merchantId = process.env.FREEDOM_MERCHANT_ID;
    const secretKey = process.env.FREEDOM_SECRET_KEY;
    if (!merchantId || !secretKey) return null;
    return {
      provider: PaymentProvider.Freedom,
      appUrl,
      webhookSecret,
      freedom: {
        merchantId,
        secretKey,
        apiUrl: (process.env.FREEDOM_API_URL ?? "https://api.freedompay.kz").replace(/\/$/, ""),
        testingMode: process.env.FREEDOM_TESTING_MODE === "1",
        recurring: process.env.FREEDOM_RECURRING === "1",
      },
    };
  }
  return null;
};
