import { HOME_SEGMENT } from "@/shared/lib/module-contract";
import type { ValueOf } from "@/shared/lib/types";

// Разделы модуля в кабинете: /dashboard/[orgSlug]/attendance/<segment>.
export const AttendanceSegment = {
  Home: HOME_SEGMENT,
  Employees: "employees",
  Settings: "settings",
} as const;

export type AttendanceSegment = ValueOf<typeof AttendanceSegment>;

// Виды QR модуля (qr_codes.purpose).
export const AttendanceQrPurpose = {
  CheckIn: "check_in",
} as const;

export type AttendanceQrPurpose = ValueOf<typeof AttendanceQrPurpose>;
