import type { ValueOf } from "@/shared/lib/types";

// Якоря разделов лендинга: общие для шапки, подвала и самих разделов.
export const landingSections = {
  modules: "modules",
  how: "how",
  pricing: "pricing",
  about: "about",
} as const;

export type LandingSection = keyof typeof landingSections;

// Ключи модулей. Совпадают с modules.key в миграции ядра.
export const ModuleKey = {
  Attendance: "attendance",
  Feedback: "feedback",
  Menu: "menu",
  Bonus: "bonus",
} as const;

export type ModuleKey = ValueOf<typeof ModuleKey>;

export const moduleKeys: readonly ModuleKey[] = Object.values(ModuleKey);

// Совпадает с modules.is_available в миграции ядра.
export const availableModules: readonly ModuleKey[] = [
  ModuleKey.Attendance,
  ModuleKey.Feedback,
  ModuleKey.Menu,
];
