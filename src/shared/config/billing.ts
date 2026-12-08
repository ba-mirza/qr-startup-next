import type { ValueOf } from "@/shared/lib/types";

// Совпадают с enum billing_* в миграции ядра.
export const PlanKind = {
  Module: "module",
  Bundle: "bundle",
} as const;

export type PlanKind = ValueOf<typeof PlanKind>;

// Что ограничивает тариф: активные доступы персонала и активные QR модуля.
export const BillingResource = {
  Staff: "staff",
  Qr: "qr",
} as const;

export type BillingResource = ValueOf<typeof BillingResource>;

export const SubscriptionStatus = {
  Pending: "pending",
  Active: "active",
  Canceled: "canceled",
} as const;

export type SubscriptionStatus = ValueOf<typeof SubscriptionStatus>;

export const InvoiceKind = {
  Subscription: "subscription",
  Renewal: "renewal",
  Addon: "addon",
} as const;

export type InvoiceKind = ValueOf<typeof InvoiceKind>;

export const InvoiceStatus = {
  Pending: "pending",
  Paid: "paid",
  Failed: "failed",
} as const;

export type InvoiceStatus = ValueOf<typeof InvoiceStatus>;

// Mock — тестовая оплата на нашем сайте, Freedom — Freedom Pay. Выбирается BILLING_PROVIDER.
export const PaymentProvider = {
  Mock: "mock",
  Freedom: "freedom",
} as const;

export type PaymentProvider = ValueOf<typeof PaymentProvider>;

// ?payment= на странице подписки после возврата с оплаты.
export const PaymentReturn = {
  Success: "success",
  Failed: "failed",
} as const;

export type PaymentReturn = ValueOf<typeof PaymentReturn>;

// Путь уведомления об оплате. Последний сегмент — имя скрипта в подписи Freedom Pay.
export const PAYMENT_RESULT_PATH = "/api/billing/result";
export const PAYMENT_RESULT_SCRIPT = "result";
