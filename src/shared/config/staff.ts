import type { ValueOf } from "@/shared/lib/types";

// Секрет входа персонала. Совпадает с enum staff_secret_kind в миграции ядра.
export const StaffSecretKind = {
  Password: "password",
  Pin: "pin",
} as const;

export type StaffSecretKind = ValueOf<typeof StaffSecretKind>;
