import type { ImportRow } from "../model/import-menu";
import { MenuActionKind } from "../model/keys";
import type { Supabase } from "@/shared/api/supabase";
import type { CategoryValues, ItemValues } from "../model/editor.schema";

export class MenuError extends Error {
  constructor(
    readonly key:
      | "duplicate"
      | "related"
      | "access"
      | "unavailable"
      | "soon"
      | "invalidImport"
      | "unknown",
  ) {
    super(key);
  }
}
const check = (error: { code: string; message: string } | null) => {
  if (!error) return;
  if (error.code === "23505") throw new MenuError("duplicate");
  if (error.code === "23503") throw new MenuError("related");
  if (error.code === "42501" || error.code === "PGRST116") throw new MenuError("access");
  if (error.message === "qr_not_found" || error.message === "module_inactive")
    throw new MenuError("unavailable");
  if (error.message === "call_too_soon") throw new MenuError("soon");
  if (error.message === "invalid_import") throw new MenuError("invalidImport");
  throw new MenuError("unknown");
};
export const errorKey = (error: Error | null) =>
  error instanceof MenuError ? error.key : "unknown";
export type EditorAction =
  | { kind: typeof MenuActionKind.Category; id?: string; values: CategoryValues }
  | { kind: typeof MenuActionKind.Item; id?: string; values: ItemValues }
  | { kind: typeof MenuActionKind.DeleteCategory | typeof MenuActionKind.DeleteItem; id: string };

export const menuApi = {
  importItems: async (client: Supabase, org: string, rows: ImportRow[]) => {
    const { data, error } = await client.rpc("menu_import_items", { p_org: org, p_rows: rows });
    check(error);
    if (data === null) throw new MenuError("unknown");
    return data;
  },
  catalog: async (client: Supabase, org: string) => {
    const { data, error } = await client
      .from("menu_categories")
      .select("id,name,menu_items(id,name,price,is_available)")
      .eq("organization_id", org)
      .order("name")
      .order("name", { referencedTable: "menu_items" });
    check(error);
    return (data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      items: c.menu_items.map((i) => ({
        id: i.id,
        name: i.name,
        price: i.price,
        isAvailable: i.is_available,
        categoryId: c.id,
      })),
    }));
  },
  edit: async (client: Supabase, org: string, action: EditorAction) => {
    const cats = client.from("menu_categories");
    const dishes = client.from("menu_items");
    switch (action.kind) {
      case MenuActionKind.Category: {
        const query = action.id
          ? cats.update(action.values).eq("id", action.id).eq("organization_id", org)
          : cats.insert({ ...action.values, organization_id: org });
        return check((await query.select("id").single()).error);
      }
      case MenuActionKind.Item: {
        const { name, price, categoryId, isAvailable } = action.values;
        const row = { name, price, category_id: categoryId, is_available: isAvailable };
        const query = action.id
          ? dishes.update(row).eq("id", action.id).eq("organization_id", org)
          : dishes.insert({ ...row, organization_id: org });
        return check((await query.select("id").single()).error);
      }
      case MenuActionKind.DeleteCategory:
        return check(
          (await cats.delete().eq("organization_id", org).eq("id", action.id).select("id").single())
            .error,
        );
      case MenuActionKind.DeleteItem:
        return check(
          (
            await dishes
              .delete()
              .eq("organization_id", org)
              .eq("id", action.id)
              .select("id")
              .single()
          ).error,
        );
    }
  },
  calls: async (client: Supabase, org: string) => {
    const { data, error } = await client
      .from("menu_waiter_calls")
      .select("id,table_label,point_name,created_at,qr_code_id")
      .eq("organization_id", org)
      .eq("is_open", true)
      .order("created_at");
    check(error);
    return (data ?? []).map((c) => ({
      id: c.id,
      table: c.table_label,
      qrId: c.qr_code_id,
      point: c.point_name,
      createdAt: c.created_at,
    }));
  },
  close: async (client: Supabase, org: string, id: string) =>
    check(
      (
        await client
          .from("menu_waiter_calls")
          .update({ is_open: false })
          .eq("organization_id", org)
          .eq("id", id)
          .select("id")
          .single()
      ).error,
    ),
  open: async (client: Supabase, token: string) => {
    const { data, error } = await client.rpc("menu_open_menu", { p_token: token });
    check(error);
    if (!data) throw new MenuError("unavailable");
    return data;
  },
  call: async (client: Supabase, token: string) =>
    check((await client.rpc("menu_call_waiter", { p_token: token })).error),
};
export type MenuCategory = Awaited<ReturnType<typeof menuApi.catalog>>[number];
export type MenuItem = MenuCategory["items"][number];
