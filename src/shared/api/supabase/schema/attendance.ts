// Модуль «attendance»: таблицы attendance_* и функции attendance_* из миграций *_attendance_*.sql.
// Формат — как у `supabase gen types` (см. schema/core.ts).

export type AttendanceEnums = {
  attendance_geo_status: "ok" | "far" | "no_point_location";
};

type GeoStatus = AttendanceEnums["attendance_geo_status"];

type AttendanceShiftJson = {
  id: string;
  check_in_at: string;
  check_in_point_name: string;
  check_out_at: string | null;
  check_out_point_name: string | null;
  auto_closed: boolean;
};

export type AttendanceScanAction = "check_in" | "check_out" | "already_in" | "already_out";

export type AttendanceScanJson =
  | {
      ok: true;
      action: AttendanceScanAction;
      staff_name: string;
      point_name: string;
      timezone: string;
      check_in_at: string;
      check_out_at?: string;
      geo_status?: GeoStatus | null;
      distance_m?: number | null;
    }
  | {
      ok: false;
      error: "requirements";
      action: "check_in" | "check_out";
      selfie: boolean;
      selfie_consent: boolean;
      location: boolean;
      organization_id: string;
      staff_account_id: string;
    }
  | { ok: false; error: string; organization_slug?: string };

export type AttendanceTables = {
  attendance_settings: {
    Row: {
      organization_id: string;
      auto_close_time: string;
      repeat_scan_minutes: number;
      selfie_on_check_in: boolean;
      geo_required: boolean;
      geo_radius_m: number;
      created_at: string;
    };
    Insert: {
      organization_id: string;
      auto_close_time?: string;
      repeat_scan_minutes?: number;
      selfie_on_check_in?: boolean;
      geo_required?: boolean;
      geo_radius_m?: number;
    };
    Update: {
      auto_close_time?: string;
      repeat_scan_minutes?: number;
      selfie_on_check_in?: boolean;
      geo_required?: boolean;
      geo_radius_m?: number;
    };
    Relationships: [
      {
        foreignKeyName: "attendance_settings_organization_id_fkey";
        columns: ["organization_id"];
        isOneToOne: true;
        referencedRelation: "organizations";
        referencedColumns: ["id"];
      },
    ];
  };
  attendance_shifts: {
    Row: {
      id: string;
      organization_id: string;
      staff_account_id: string;
      check_in_at: string;
      check_in_point_id: string;
      check_out_at: string | null;
      check_out_point_id: string | null;
      auto_closed: boolean;
      check_in_selfie_path: string | null;
      check_in_lat: number | null;
      check_in_lng: number | null;
      check_in_accuracy_m: number | null;
      check_in_distance_m: number | null;
      check_in_geo_status: GeoStatus | null;
      check_out_lat: number | null;
      check_out_lng: number | null;
      check_out_accuracy_m: number | null;
      check_out_distance_m: number | null;
      check_out_geo_status: GeoStatus | null;
      created_at: string;
    };
    Insert: never;
    Update: never;
    Relationships: [];
  };
  attendance_selfie_consents: {
    Row: {
      staff_account_id: string;
      organization_id: string;
      consented_at: string;
      created_at: string;
    };
    Insert: never;
    Update: never;
    Relationships: [];
  };
};

export type AttendanceFunctions = {
  attendance_scan: {
    Args: {
      p_token: string;
      p_selfie_path?: string | null;
      p_lat?: number | null;
      p_lng?: number | null;
      p_accuracy_m?: number | null;
    };
    Returns: AttendanceScanJson;
  };
  attendance_give_selfie_consent: { Args: { p_organization_id: string }; Returns: undefined };
  attendance_journal: {
    Args: { p_organization_id: string; p_day?: string | null };
    Returns: {
      day: string;
      today: string;
      timezone: string;
      shifts: (AttendanceShiftJson & {
        staff_account_id: string;
        staff_name: string;
        check_in_selfie_path: string | null;
        check_in_geo_status: GeoStatus | null;
        check_in_distance_m: number | null;
        check_out_geo_status: GeoStatus | null;
        check_out_distance_m: number | null;
      })[];
    };
  };
  attendance_my_shifts: {
    Args: { p_organization_id: string };
    Returns: { timezone: string; shifts: AttendanceShiftJson[] };
  };
};
