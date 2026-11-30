import type { useFormatter, useTranslations } from "next-intl";

type Format = ReturnType<typeof useFormatter>;
type ShiftT = ReturnType<typeof useTranslations<"attendance.shift">>;

// Время отметки по часам организации, а не браузера.
export const formatTime = (format: Format, iso: string, timeZone: string) =>
  format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit", timeZone });

export const formatDuration = (t: ShiftT, fromIso: string, toIso: string) => {
  const total = Math.max(0, Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return hours > 0 ? t("duration", { hours, minutes }) : t("durationMinutes", { minutes });
};

// "2026-11-30" ± n дней. День — календарная дата организации, без часового пояса.
export const shiftDay = (day: string, delta: number) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
};
