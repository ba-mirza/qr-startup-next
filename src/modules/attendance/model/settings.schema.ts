import { z } from "zod";

// Как check в attendance_settings. Сообщения — ключи attendance.settings.errors.
export const attendanceSettingsSchema = z.object({
  autoCloseTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "timeInvalid"),
  repeatScanMinutes: z
    .number("minutesRange")
    .int("minutesRange")
    .min(0, "minutesRange")
    .max(120, "minutesRange"),
  selfieOnCheckIn: z.boolean(),
  geoRequired: z.boolean(),
  geoRadiusM: z
    .number("radiusRange")
    .int("radiusRange")
    .min(50, "radiusRange")
    .max(1000, "radiusRange"),
});

export type AttendanceSettingsValues = z.infer<typeof attendanceSettingsSchema>;
