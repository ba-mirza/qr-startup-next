import { HOME_SEGMENT } from "@/shared/lib/module-contract";
import type { ValueOf } from "@/shared/lib/types";
export const MenuSegment = { Home: HOME_SEGMENT, Calls: "calls" } as const;
export type MenuSegment = ValueOf<typeof MenuSegment>;
export const MenuQrPurpose = { Table: "table" } as const;
export type MenuQrPurpose = ValueOf<typeof MenuQrPurpose>;

export const MenuActionKind = {
  Category: "category",
  Item: "item",
  DeleteCategory: "deleteCategory",
  DeleteItem: "deleteItem",
} as const;
export type MenuActionKind = ValueOf<typeof MenuActionKind>;
