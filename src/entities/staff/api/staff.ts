import type { Supabase, Tables } from "@/shared/api/supabase";
import { isModuleKey } from "@/shared/config/module-keys";
import type { ModuleKey } from "@/shared/config/site";

import type { StaffAccount, StaffCreateInput, StaffCredentials, StaffMe } from "../model/types";

const toStaffAccount = (row: Tables<"staff_accounts">): StaffAccount[] =>
  isModuleKey(row.module)
    ? [
        {
          id: row.id,
          organizationId: row.organization_id,
          module: row.module,
          pointId: row.point_id,
          name: row.name,
          login: row.login,
          secretKind: row.secret_kind,
          deviceLimit: row.device_limit,
          lockedUntil: row.locked_until,
          isActive: row.is_active,
          createdAt: row.created_at,
        },
      ]
    : [];

export type StaffErrorKey =
  | "forbidden"
  | "moduleInactive"
  | "invalidName"
  | "invalidLogin"
  | "invalidPoint"
  | "loginTaken"
  | "limitReached"
  | "unknown";

const STAFF_ERRORS: Record<string, StaffErrorKey> = {
  forbidden: "forbidden",
  module_inactive: "moduleInactive",
  invalid_name: "invalidName",
  invalid_login: "invalidLogin",
  invalid_point: "invalidPoint",
  login_taken: "loginTaken",
  limit_reached: "limitReached",
};

export class StaffError extends Error {
  constructor(readonly key: StaffErrorKey) {
    super(key);
  }
}

const toStaffError = (error: { message: string; code?: string }) =>
  new StaffError(STAFF_ERRORS[error.message] ?? (error.code === "42501" ? "forbidden" : "unknown"));

export type StaffSignInErrorKey =
  | "invalidCredentials"
  | "accountLocked"
  | "moduleInactive"
  | "ownerSession"
  | "unavailable"
  | "unknown";

const SIGN_IN_ERRORS: Record<string, StaffSignInErrorKey> = {
  invalid_credentials: "invalidCredentials",
  account_locked: "accountLocked",
  module_inactive: "moduleInactive",
  not_anonymous: "ownerSession",
};

export class StaffSignInError extends Error {
  constructor(readonly key: StaffSignInErrorKey) {
    super(key);
  }
}

export const staffApi = {
  listForModule: async (
    client: Supabase,
    organizationId: string,
    module: ModuleKey,
  ): Promise<StaffAccount[]> => {
    const { data, error } = await client
      .from("staff_accounts")
      .select(
        "id, organization_id, module, point_id, name, login, secret_kind, device_limit, locked_until, is_active, created_at",
      )
      .eq("organization_id", organizationId)
      .eq("module", module)
      .order("is_active", { ascending: false })
      .order("name");
    if (error) throw error;
    return data.flatMap(toStaffAccount);
  },

  create: async (client: Supabase, input: StaffCreateInput): Promise<StaffCredentials> => {
    const { data, error } = await client.rpc("staff_create", {
      p_organization_id: input.organizationId,
      p_module: input.module,
      p_name: input.name,
      p_login: input.login,
      p_secret_kind: input.secretKind,
      p_point_id: input.pointId,
    });
    if (error) throw toStaffError(error);
    return { id: data.id, login: input.login.trim().toLowerCase(), secret: data.secret };
  },

  resetSecret: async (client: Supabase, account: StaffAccount): Promise<StaffCredentials> => {
    const { data, error } = await client.rpc("staff_reset_secret", {
      p_staff_account_id: account.id,
    });
    if (error) throw toStaffError(error);
    return { id: account.id, login: account.login, secret: data };
  },

  unlock: async (client: Supabase, id: string): Promise<void> => {
    const { error } = await client.rpc("staff_unlock", { p_staff_account_id: id });
    if (error) throw toStaffError(error);
  },

  setActive: async (client: Supabase, id: string, isActive: boolean): Promise<void> => {
    const { error } = await client
      .from("staff_accounts")
      .update({ is_active: isActive })
      .eq("id", id);
    if (error) throw toStaffError(error);
  },

  // Вход персонала: анонимная сессия Supabase + привязка к доступу в staff_sign_in.
  // Владелец, вошедший по email, сначала выходит: одна сессия браузера — одна роль.
  signIn: async (
    client: Supabase,
    input: { organizationSlug: string; login: string; secret: string },
  ): Promise<ModuleKey> => {
    const {
      data: { user },
    } = await client.auth.getUser();
    if (user && !user.is_anonymous) throw new StaffSignInError("ownerSession");
    if (!user) {
      const { error } = await client.auth.signInAnonymously();
      if (error) throw new StaffSignInError("unavailable");
    }

    const { data, error } = await client.rpc("staff_sign_in", {
      p_organization_slug: input.organizationSlug,
      p_login: input.login,
      p_secret: input.secret,
    });
    if (error) throw new StaffSignInError("unknown");
    if (!data.ok) throw new StaffSignInError(SIGN_IN_ERRORS[data.error] ?? "unknown");
    if (!isModuleKey(data.module)) throw new StaffSignInError("unknown");
    return data.module;
  },

  signOut: async (client: Supabase): Promise<void> => {
    await client.rpc("staff_sign_out");
    await client.auth.signOut();
  },

  me: async (client: Supabase): Promise<StaffMe | null> => {
    const { data, error } = await client.rpc("staff_me");
    if (error || !data || !isModuleKey(data.module)) return null;
    return { ...data, module: data.module };
  },
};
