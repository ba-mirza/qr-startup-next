import type { Supabase, Tables } from "@/shared/api/supabase";
import { isModuleKey } from "@/shared/config/module-keys";

import type { QrCode, QrIssueInput, ResolvedQr } from "../model/types";

// Строка с модулем вне каталога в типах не нужна: FK на modules такого не допустит,
// а модуль, о котором фронт ещё не знает, просто не показываем.
const toQrCode = (row: Tables<"qr_codes">): QrCode[] =>
  isModuleKey(row.module)
    ? [
        {
          id: row.id,
          pointId: row.point_id,
          module: row.module,
          purpose: row.purpose,
          label: row.label,
          token: row.token,
          isActive: row.is_active,
          createdAt: row.created_at,
        },
      ]
    : [];

export type QrErrorKey = "forbidden" | "moduleInactive" | "notFound" | "limitReached" | "unknown";

export class QrError extends Error {
  constructor(readonly key: QrErrorKey) {
    super(key);
  }
}

// 42501 — нет прав; что это значит, зависит от операции.
const toQrError = (error: { message: string; code?: string }, onDenied: QrErrorKey) =>
  new QrError(
    error.message === "limit_reached"
      ? "limitReached"
      : error.code === "42501"
        ? onDenied
        : "unknown",
  );

export const qrApi = {
  // null — QR недействителен, выключен, истёк или модуль не подключён.
  resolve: async (client: Supabase, token: string): Promise<ResolvedQr | null> => {
    const { data, error } = await client.rpc("resolve_qr", { p_token: token });
    if (error || !isModuleKey(data.module)) return null;
    return { module: data.module, purpose: data.purpose };
  },

  listForOrganization: async (client: Supabase, organizationId: string): Promise<QrCode[]> => {
    const { data, error } = await client
      .from("qr_codes")
      .select("*")
      .eq("organization_id", organizationId)
      .order("created_at");
    if (error) throw error;
    return data.flatMap(toQrCode);
  },

  // RLS пропускает выпуск только владельцу и только для подключённого модуля;
  // UI предлагает лишь подключённые модули, так что 42501 здесь — нет прав.
  issue: async (client: Supabase, organizationId: string, input: QrIssueInput): Promise<void> => {
    const { error } = await client.from("qr_codes").insert({
      organization_id: organizationId,
      point_id: input.pointId,
      module: input.module,
      purpose: input.purpose,
      label: input.label,
    });
    if (error) throw toQrError(error, "forbidden");
  },

  // Старый QR выключается, новый с тем же назначением выпускается одной транзакцией.
  reissue: async (client: Supabase, id: string): Promise<void> => {
    const { error } = await client.rpc("reissue_qr", { p_qr_id: id });
    if (!error) return;
    // Обновить старый QR удалось, значит права владельца есть: 42501 — от вставки нового,
    // то есть модуль не подключён.
    if (error.message === "qr_not_found") throw new QrError("notFound");
    throw toQrError(error, "moduleInactive");
  },

  setActive: async (client: Supabase, id: string, isActive: boolean): Promise<void> => {
    const { error } = await client.from("qr_codes").update({ is_active: isActive }).eq("id", id);
    if (error) throw toQrError(error, "forbidden");
  },
};
