import type { CoreTables } from "./core";

export type MenuEnums = Record<never, never>;
type Row = { id: string; organization_id: string; created_at: string };
type Category = { name: string };
type Item = Category & { category_id: string; price: number; is_available: boolean };
type Call = {
  qr_code_id: string;
  point_id: string;
  point_name: string;
  table_label: string | null;
  is_open: boolean;
};

type OrgRelation<Name extends string> = {
  foreignKeyName: Name;
  columns: ["organization_id"];
  isOneToOne: false;
  referencedRelation: "organizations";
  referencedColumns: ["id"];
};
export type MenuTables = {
  menu_categories: {
    Row: Row & Category;
    Insert: { organization_id: string } & Category;
    Update: Partial<Category>;
    Relationships: [OrgRelation<"menu_categories_organization_id_fkey">];
  };
  menu_items: {
    Row: Row & Item;
    Insert: { organization_id: string; is_available?: boolean } & Omit<Item, "is_available">;
    Update: Partial<Item>;
    Relationships: [
      OrgRelation<"menu_items_organization_id_fkey">,
      {
        foreignKeyName: "menu_items_organization_id_category_id_fkey";
        columns: ["organization_id", "category_id"];
        isOneToOne: false;
        referencedRelation: "menu_categories";
        referencedColumns: ["organization_id", "id"];
      },
    ];
  };
  menu_waiter_calls: {
    Row: Row & Call;
    Insert: { organization_id: string; is_open?: boolean; table_label?: string | null } & Omit<
      Call,
      "is_open" | "table_label"
    >;
    Update: { is_open?: boolean };
    Relationships: [
      OrgRelation<"menu_waiter_calls_organization_id_fkey">,
      {
        foreignKeyName: "menu_waiter_calls_qr_code_id_fkey";
        columns: ["qr_code_id"];
        isOneToOne: false;
        referencedRelation: "qr_codes";
        referencedColumns: ["id"];
      },
      {
        foreignKeyName: "menu_waiter_calls_point_id_organization_id_fkey";
        columns: ["point_id", "organization_id"];
        isOneToOne: false;
        referencedRelation: "points";
        referencedColumns: ["id", "organization_id"];
      },
    ];
  };
};
type Token = { p_token: string };
export type MenuFunctions = {
  menu_import_items: {
    Args: {
      p_org: string;
      p_rows: { category: string; name: string; price: number; available: boolean }[];
    };
    Returns: number;
  };
  menu_open_menu: {
    Args: Token;
    Returns: {
      point: string;
      table: string | null;
      categories: { name: string; items: { name: string; price: number }[] }[];
    };
  };
  menu_call_waiter: { Args: Token; Returns: undefined };
  menu_table_qr: { Args: Token; Returns: CoreTables["qr_codes"]["Row"] };
};
