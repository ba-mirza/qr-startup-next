import type {
  BillingResource,
  InvoiceKind,
  InvoiceStatus,
  PlanKind,
  SubscriptionStatus,
} from "@/shared/config/billing";
import type { ModuleKey } from "@/shared/config/site";

export type PlanLimit = {
  module: ModuleKey;
  resource: BillingResource;
  // Входит в цену тарифа и действует в пробный период.
  included: number;
  maxQuantity: number;
};

export type Plan = {
  key: string;
  kind: PlanKind;
  // Тенге за период.
  price: number;
  periodMonths: number;
  // Цена единицы лимита сверх включённого за период.
  unitPrice: number;
  modules: ModuleKey[];
  limits: PlanLimit[];
};

export type SubscriptionLimit = {
  module: ModuleKey;
  resource: BillingResource;
  quantity: number;
  // С продления: уменьшение ждёт следующего периода.
  renewalQuantity: number;
};

export type Subscription = {
  id: string;
  planKey: string;
  status: SubscriptionStatus;
  autoRenew: boolean;
  periodStart: string | null;
  periodEnd: string | null;
  cardPan: string | null;
  limits: SubscriptionLimit[];
};

export type Invoice = {
  id: string;
  planKey: string | null;
  kind: InvoiceKind;
  status: InvoiceStatus;
  amount: number;
  cardPan: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  paidAt: string | null;
  createdAt: string;
};

export type LimitInput = { module: ModuleKey; resource: BillingResource; quantity: number };

// invoiceId = null — платить не за что (лимиты только уменьшили).
export type CheckoutInvoice = { invoiceId: string | null; amount: number };
