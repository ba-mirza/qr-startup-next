import type { Supabase, Tables } from "@/shared/api/supabase";

import type { Point, PointInput } from "../model/types";

const toPoint = (row: Tables<"points">): Point => ({
  id: row.id,
  organizationId: row.organization_id,
  name: row.name,
  address: row.address,
  latitude: row.latitude,
  longitude: row.longitude,
  isMain: row.is_main,
  isActive: row.is_active,
});

export type PointErrorKey = "forbidden" | "unknown";

export class PointError extends Error {
  constructor(readonly key: PointErrorKey) {
    super(key);
  }
}

// 42501 — запрет RLS или прав на колонку: менять точки может только владелец.
const toPointError = (error: { code?: string }) =>
  new PointError(error.code === "42501" ? "forbidden" : "unknown");

const toRow = (input: PointInput) => ({
  name: input.name,
  address: input.address,
  latitude: input.latitude,
  longitude: input.longitude,
});

export const pointApi = {
  // Главная точка первой, дальше по дате создания.
  listForOrganization: async (client: Supabase, organizationId: string): Promise<Point[]> => {
    const { data, error } = await client
      .from("points")
      .select("*")
      .eq("organization_id", organizationId)
      .order("is_main", { ascending: false })
      .order("created_at");
    if (error) throw error;
    return data.map(toPoint);
  },

  create: async (client: Supabase, organizationId: string, input: PointInput): Promise<Point> => {
    const { data, error } = await client
      .from("points")
      .insert({ organization_id: organizationId, ...toRow(input) })
      .select("*")
      .single();
    if (error) throw toPointError(error);
    return toPoint(data);
  },

  update: async (client: Supabase, id: string, input: PointInput): Promise<Point> => {
    const { data, error } = await client
      .from("points")
      .update(toRow(input))
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw toPointError(error);
    return toPoint(data);
  },

  // Точки не удаляются: к ним привязаны QR и история модулей.
  setActive: async (client: Supabase, id: string, isActive: boolean): Promise<void> => {
    const { error } = await client.from("points").update({ is_active: isActive }).eq("id", id);
    if (error) throw toPointError(error);
  },
};
