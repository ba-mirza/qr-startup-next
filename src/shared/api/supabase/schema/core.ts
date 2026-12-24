// Ядро: таблицы и функции из миграций *_core*.sql. Формат — как у `supabase gen types`.

export type CoreEnums = {
  tax_id_type: "bin" | "iin";
  member_role: "owner" | "cashier";
  org_module_status: "setup" | "active" | "expired";
  staff_secret_kind: "password" | "pin";
  billing_plan_kind: "module" | "bundle";
  billing_resource: "staff" | "qr";
  billing_subscription_status: "pending" | "active" | "canceled";
  billing_invoice_kind: "subscription" | "renewal" | "addon";
  billing_invoice_status: "pending" | "paid" | "failed";
};

type OrganizationRow = {
  id: string;
  name: string;
  tax_id: string;
  tax_id_type: CoreEnums["tax_id_type"];
  slug: string;
  timezone: string;
  created_by: string;
  created_at: string;
};

type OrgModuleRow = {
  organization_id: string;
  module: string;
  status: CoreEnums["org_module_status"];
  active_until: string | null;
  trial_used: boolean;
  created_at: string;
};

// Хеш секрета клиенту не выдаётся (права на колонки), поэтому его нет в Row.
type StaffAccountRow = {
  id: string;
  organization_id: string;
  module: string;
  point_id: string | null;
  name: string;
  login: string;
  secret_kind: CoreEnums["staff_secret_kind"];
  device_limit: number | null;
  locked_until: string | null;
  is_active: boolean;
  created_at: string;
};

// Ответ staff_me(): доступ текущей сессии персонала.
export type StaffMeJson = {
  id: string;
  name: string;
  module: string;
  organization: { id: string; slug: string; name: string };
  point: { id: string; name: string } | null;
};

// Лимит в счёте и во вводе владельца.
export type BillingLimitJson = {
  module: string;
  resource: CoreEnums["billing_resource"];
  quantity: number;
};

type BillingInvoiceRow = {
  id: string;
  organization_id: string;
  subscription_id: string;
  kind: CoreEnums["billing_invoice_kind"];
  status: CoreEnums["billing_invoice_status"];
  amount: number;
  limits: BillingLimitJson[];
  provider: string;
  provider_payment_id: string | null;
  card_pan: string | null;
  period_start: string | null;
  period_end: string | null;
  paid_at: string | null;
  created_at: string;
};

// Токен карты клиенту не выдаётся (права на колонки), поэтому его нет в Row.
type BillingSubscriptionRow = {
  id: string;
  organization_id: string;
  plan_key: string;
  status: CoreEnums["billing_subscription_status"];
  auto_renew: boolean;
  current_period_start: string | null;
  current_period_end: string | null;
  card_pan: string | null;
  canceled_at: string | null;
  created_at: string;
};

type BillingCheckoutJson = { invoice_id: string | null; amount: number };

export type CoreTables = {
  billing_plans: {
    Row: {
      key: string;
      kind: CoreEnums["billing_plan_kind"];
      price: number;
      period_months: number;
      addon_percent: number;
      is_active: boolean;
      sort_order: number;
      created_at: string;
    };
    Insert: never;
    Update: never;
    Relationships: [];
  };
  billing_plan_modules: {
    Row: { plan_key: string; module: string; created_at: string };
    Insert: never;
    Update: never;
    Relationships: [];
  };
  billing_plan_limits: {
    Row: {
      plan_key: string;
      module: string;
      resource: CoreEnums["billing_resource"];
      included: number;
      max_quantity: number;
      created_at: string;
    };
    Insert: never;
    Update: never;
    Relationships: [];
  };
  billing_subscriptions: {
    Row: BillingSubscriptionRow;
    Insert: never;
    Update: { auto_renew?: boolean };
    Relationships: [];
  };
  billing_subscription_limits: {
    Row: {
      subscription_id: string;
      module: string;
      resource: CoreEnums["billing_resource"];
      quantity: number;
      renewal_quantity: number;
      created_at: string;
    };
    Insert: never;
    Update: never;
    Relationships: [];
  };
  billing_invoices: {
    Row: BillingInvoiceRow;
    Insert: never;
    Update: never;
    Relationships: [];
  };
  staff_accounts: {
    Row: StaffAccountRow;
    Insert: never;
    Update: { name?: string; point_id?: string | null; is_active?: boolean };
    Relationships: [
      {
        foreignKeyName: "staff_accounts_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: false;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
      {
        foreignKeyName: "staff_accounts_point_same_org_fkey";
        columns: ["point_id", "organization_id"];
        isOneToOne: false;
        referencedRelation: "points";
        referencedColumns: ["id", "organization_id"];
      },
    ];
  };
  modules: {
    Row: {
      key: string;
      name: string;
      description: string;
      price_monthly: number | null;
      trial_days: number;
      is_available: boolean;
      sort_order: number;
      created_at: string;
    };
    Insert: never;
    Update: never;
    Relationships: [];
  };
  organizations: {
    Row: OrganizationRow;
    Insert: never;
    Update: { name?: string; timezone?: string };
    Relationships: [];
  };
  points: {
    Row: {
      id: string;
      organization_id: string;
      name: string;
      address: string | null;
      latitude: number | null;
      longitude: number | null;
      is_main: boolean;
      is_active: boolean;
      created_at: string;
    };
    Insert: {
      id?: string;
      organization_id: string;
      name: string;
      address?: string | null;
      latitude?: number | null;
      longitude?: number | null;
      is_active?: boolean;
    };
    Update: {
      name?: string;
      address?: string | null;
      latitude?: number | null;
      longitude?: number | null;
      is_active?: boolean;
    };
    Relationships: [
      {
        foreignKeyName: "points_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: false;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
    ];
  };
  org_members: {
    Row: {
      id: string;
      organization_id: string;
      user_id: string;
      role: CoreEnums["member_role"];
      point_id: string | null;
      is_active: boolean;
      created_at: string;
    };
    Insert: never;
    Update: never;
    Relationships: [
      {
        foreignKeyName: "org_members_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: false;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
      {
        foreignKeyName: "org_members_point_same_org_fkey";
        columns: ["point_id", "organization_id"];
        isOneToOne: false;
        referencedRelation: "points";
        referencedColumns: ["id", "organization_id"];
      },
    ];
  };
  qr_codes: {
    Row: {
      id: string;
      organization_id: string;
      point_id: string | null;
      module: string;
      purpose: string;
      token: string;
      label: string | null;
      expires_at: string | null;
      is_active: boolean;
      created_at: string;
    };
    Insert: {
      organization_id: string;
      point_id?: string | null;
      module: string;
      purpose: string;
      label?: string | null;
      expires_at?: string | null;
    };
    Update: { is_active?: boolean; label?: string | null };
    Relationships: [
      {
        foreignKeyName: "qr_codes_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: false;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
      {
        foreignKeyName: "qr_codes_point_same_org_fkey";
        columns: ["point_id", "organization_id"];
        isOneToOne: false;
        referencedRelation: "points";
        referencedColumns: ["id", "organization_id"];
      },
      {
        foreignKeyName: "qr_codes_module_fkey";
        columns: ["module"];
        isOneToOne: false;
        referencedRelation: "modules";
        referencedColumns: ["key"];
      },
    ];
  };
  org_modules: {
    Row: OrgModuleRow;
    Insert: never;
    Update: never;
    Relationships: [
      {
        foreignKeyName: "org_modules_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: false;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
      {
        foreignKeyName: "org_modules_module_fkey";
        columns: ["module"];
        isOneToOne: false;
        referencedRelation: "modules";
        referencedColumns: ["key"];
      },
    ];
  };
};

export type CoreFunctions = {
  billing_checkout: {
    Args: {
      p_organization_id: string;
      p_plan_key: string;
      p_limits: BillingLimitJson[];
      p_provider: string;
    };
    Returns: BillingCheckoutJson;
  };
  billing_change_limits: {
    Args: { p_subscription_id: string; p_limits: BillingLimitJson[]; p_provider: string };
    Returns: BillingCheckoutJson;
  };
  billing_apply_payment: {
    Args: {
      p_secret: string;
      p_invoice_id: string;
      p_success: boolean;
      p_provider_payment_id?: string | null;
      p_card_pan?: string | null;
      p_card_token?: string | null;
    };
    Returns: "paid" | "already_paid" | "failed";
  };
  staff_create: {
    Args: {
      p_organization_id: string;
      p_module: string;
      p_name: string;
      p_login: string;
      p_secret_kind: CoreEnums["staff_secret_kind"];
      p_point_id?: string | null;
    };
    Returns: { id: string; secret: string };
  };
  staff_reset_secret: { Args: { p_staff_account_id: string }; Returns: string };
  staff_unlock: { Args: { p_staff_account_id: string }; Returns: undefined };
  staff_sign_in: {
    Args: { p_organization_slug: string; p_login: string; p_secret: string };
    Returns: { ok: true; module: string } | { ok: false; error: string };
  };
  staff_sign_out: { Args: Record<string, never>; Returns: undefined };
  staff_me: { Args: Record<string, never>; Returns: StaffMeJson | null };
  current_staff_id: { Args: { p_organization_id: string; p_module: string }; Returns: string | null };
  is_anonymous: { Args: Record<string, never>; Returns: boolean };
  reissue_qr: {
    Args: { p_qr_id: string };
    Returns: CoreTables["qr_codes"]["Row"];
  };
  resolve_qr: {
    Args: { p_token: string };
    Returns: { module: string; purpose: string };
  };
  create_organization: {
    Args: {
      p_name: string;
      p_tax_id: string;
      p_tax_id_type: CoreEnums["tax_id_type"];
      p_timezone?: string;
    };
    Returns: OrganizationRow;
  };
  start_module_trial: {
    Args: { p_organization_id: string; p_module: string };
    Returns: OrgModuleRow;
  };
  is_org_member: {
    Args: { org: string; roles?: CoreEnums["member_role"][] };
    Returns: boolean;
  };
  has_module: {
    Args: { org: string; module_key: string };
    Returns: boolean;
  };
};
