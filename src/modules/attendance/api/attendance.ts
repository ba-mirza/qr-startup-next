import type { Supabase } from "@/shared/api/supabase";

import type {
  AttendanceGeo,
  AttendanceGeoStatus,
  AttendanceJournal,
  AttendanceMyShifts,
  AttendanceScanFailure,
  AttendanceScanInput,
  AttendanceScanResult,
  AttendanceSettings,
} from "../model/types";

export const SELFIE_BUCKET = "attendance-selfies";
// Срок signed URL, секунды: больше gcTime queryCacheConfig.staticData (6 ч).
const SELFIE_URL_TTL = 7 * 60 * 60;

const SCAN_ERRORS: Record<string, AttendanceScanFailure["error"]> = {
  qr_invalid: "qrInvalid",
  module_inactive: "moduleInactive",
  not_signed_in: "notSignedIn",
  location_invalid: "locationInvalid",
  selfie_invalid: "selfieInvalid",
};

const toGeo = (
  status: AttendanceGeoStatus | null | undefined,
  distance: number | null | undefined,
): AttendanceGeo => (status ? { status, distanceM: distance ?? null } : null);

type ShiftRow = {
  id: string;
  check_in_at: string;
  check_in_point_name: string;
  check_out_at: string | null;
  check_out_point_name: string | null;
  auto_closed: boolean;
};

const toShift = (row: ShiftRow) => ({
  id: row.id,
  checkInAt: row.check_in_at,
  checkInPointName: row.check_in_point_name,
  checkOutAt: row.check_out_at,
  checkOutPointName: row.check_out_point_name,
  autoClosed: row.auto_closed,
});

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  autoCloseTime: "00:00",
  repeatScanMinutes: 5,
  selfieOnCheckIn: false,
  geoRequired: false,
  geoRadiusM: 150,
};

export class AttendanceError extends Error {
  constructor(readonly key: "forbidden" | "moduleInactive" | "invalidSettings" | "unknown") {
    super(key);
  }
}

const toAttendanceError = (error: { message: string; code?: string }) =>
  new AttendanceError(
    error.message === "module_inactive"
      ? "moduleInactive"
      : error.message === "forbidden" || error.code === "42501"
        ? "forbidden"
        : error.code === "23514"
          ? "invalidSettings"
          : "unknown",
  );

export const attendanceApi = {
  // Отметка по скану QR точки: приход, уход или повтор в окне защиты.
  scan: async (
    client: Supabase,
    token: string,
    input?: AttendanceScanInput,
  ): Promise<AttendanceScanResult> => {
    const { data, error } = await client.rpc("attendance_scan", {
      p_token: token,
      p_selfie_path: input?.selfiePath ?? null,
      p_lat: input?.location?.lat ?? null,
      p_lng: input?.location?.lng ?? null,
      p_accuracy_m: input?.location?.accuracyM ?? null,
    });
    if (error) return { ok: false, error: "unknown", organizationSlug: null };
    if (!data.ok && data.error === "requirements" && "staff_account_id" in data) {
      return {
        ok: false,
        error: "requirements",
        action: data.action,
        selfie: data.selfie,
        selfieConsent: data.selfie_consent,
        location: data.location,
        organizationId: data.organization_id,
        staffId: data.staff_account_id,
      };
    }
    if (!data.ok) {
      return {
        ok: false,
        error: SCAN_ERRORS[data.error] ?? "unknown",
        organizationSlug: "organization_slug" in data ? (data.organization_slug ?? null) : null,
      };
    }
    return {
      ok: true,
      action: data.action,
      staffName: data.staff_name,
      pointName: data.point_name,
      timezone: data.timezone,
      checkInAt: data.check_in_at,
      checkOutAt: data.check_out_at ?? null,
      geo: toGeo(data.geo_status, data.distance_m),
    };
  },

  giveSelfieConsent: async (client: Supabase, organizationId: string): Promise<void> => {
    const { error } = await client.rpc("attendance_give_selfie_consent", {
      p_organization_id: organizationId,
    });
    if (error) throw toAttendanceError(error);
  },

  // Путь <org>/<staff>/<uuid>.jpg — его же проверяют политика Storage и attendance_scan.
  uploadSelfie: async (
    client: Supabase,
    organizationId: string,
    staffId: string,
    photo: Blob,
  ): Promise<string> => {
    const path = `${organizationId}/${staffId}/${crypto.randomUUID()}.jpg`;
    const { error } = await client.storage
      .from(SELFIE_BUCKET)
      .upload(path, photo, { contentType: "image/jpeg", upsert: false });
    if (error) throw new AttendanceError("unknown");
    return path;
  },

  // Временные ссылки на селфи для журнала: bucket закрытый, читает только владелец.
  selfieUrls: async (client: Supabase, paths: string[]): Promise<Record<string, string>> => {
    if (paths.length === 0) return {};
    const { data, error } = await client.storage
      .from(SELFIE_BUCKET)
      .createSignedUrls(paths, SELFIE_URL_TTL);
    if (error) throw toAttendanceError(error);
    return Object.fromEntries(
      data.flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl]] : [])),
    );
  },

  journal: async (
    client: Supabase,
    organizationId: string,
    day: string | null,
  ): Promise<AttendanceJournal> => {
    const { data, error } = await client.rpc("attendance_journal", {
      p_organization_id: organizationId,
      p_day: day,
    });
    if (error) throw toAttendanceError(error);
    return {
      day: data.day,
      today: data.today,
      timezone: data.timezone,
      shifts: data.shifts.map((row) => ({
        ...toShift(row),
        staffId: row.staff_account_id,
        staffName: row.staff_name,
        checkInSelfiePath: row.check_in_selfie_path,
        checkInGeo: toGeo(row.check_in_geo_status, row.check_in_distance_m),
        checkOutGeo: toGeo(row.check_out_geo_status, row.check_out_distance_m),
      })),
    };
  },

  myShifts: async (client: Supabase, organizationId: string): Promise<AttendanceMyShifts> => {
    const { data, error } = await client.rpc("attendance_my_shifts", {
      p_organization_id: organizationId,
    });
    if (error) throw toAttendanceError(error);
    return { timezone: data.timezone, shifts: data.shifts.map(toShift) };
  },

  // Строки настроек может не быть: тогда действуют значения по умолчанию из миграции.
  settings: async (client: Supabase, organizationId: string): Promise<AttendanceSettings> => {
    const { data, error } = await client
      .from("attendance_settings")
      .select(
        "auto_close_time, repeat_scan_minutes, selfie_on_check_in, geo_required, geo_radius_m",
      )
      .eq("organization_id", organizationId)
      .maybeSingle();
    if (error) throw toAttendanceError(error);
    if (!data) return DEFAULT_ATTENDANCE_SETTINGS;
    return {
      autoCloseTime: data.auto_close_time.slice(0, 5),
      repeatScanMinutes: data.repeat_scan_minutes,
      selfieOnCheckIn: data.selfie_on_check_in,
      geoRequired: data.geo_required,
      geoRadiusM: data.geo_radius_m,
    };
  },

  saveSettings: async (
    client: Supabase,
    organizationId: string,
    settings: AttendanceSettings,
  ): Promise<void> => {
    const values = {
      auto_close_time: settings.autoCloseTime,
      repeat_scan_minutes: settings.repeatScanMinutes,
      selfie_on_check_in: settings.selfieOnCheckIn,
      geo_required: settings.geoRequired,
      geo_radius_m: settings.geoRadiusM,
    };
    // Не upsert: он переписывает и organization_id, а права менять эту колонку нет.
    // Сначала обновляем; строки ещё нет — создаём.
    const updated = await client
      .from("attendance_settings")
      .update(values)
      .eq("organization_id", organizationId)
      .select("organization_id");
    if (updated.error) throw toAttendanceError(updated.error);
    if (updated.data.length > 0) return;

    const { error } = await client
      .from("attendance_settings")
      .insert({ organization_id: organizationId, ...values });
    if (error) throw toAttendanceError(error);
  },
};
