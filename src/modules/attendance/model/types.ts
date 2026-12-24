export type AttendanceGeoStatus = "ok" | "far" | "no_point_location";

// Где отметился сотрудник относительно точки. null — геолокация не запрашивалась.
export type AttendanceGeo = { status: AttendanceGeoStatus; distanceM: number | null } | null;

export type AttendanceShift = {
  id: string;
  checkInAt: string;
  checkInPointName: string;
  checkOutAt: string | null;
  checkOutPointName: string | null;
  // Смену закрыла система по времени автозакрытия: сотрудник забыл отметить уход.
  autoClosed: boolean;
};

export type AttendanceJournalShift = AttendanceShift & {
  staffId: string;
  staffName: string;
  checkInGeo: AttendanceGeo;
  checkOutGeo: AttendanceGeo;
};

export type AttendanceJournal = {
  day: string;
  today: string;
  timezone: string;
  shifts: AttendanceJournalShift[];
};

export type AttendanceMyShifts = { timezone: string; shifts: AttendanceShift[] };

export type AttendanceScanAction = "check_in" | "check_out" | "already_in" | "already_out";

export type AttendanceScanSuccess = {
  ok: true;
  action: AttendanceScanAction;
  staffName: string;
  pointName: string;
  timezone: string;
  checkInAt: string;
  checkOutAt: string | null;
  geo: AttendanceGeo;
};

// Проверка геолокации включена, а координат нет: страница запрашивает их и сканирует повторно.
export type AttendanceScanRequirements = {
  ok: false;
  error: "requirements";
  action: "check_in" | "check_out";
  location: boolean;
};

export type AttendanceScanFailure = {
  ok: false;
  error:
    | "qrInvalid"
    | "moduleInactive"
    | "notSignedIn"
    | "locationInvalid"
    | "unknown";
  organizationSlug: string | null;
};

export type AttendanceScanResult =
  AttendanceScanSuccess | AttendanceScanRequirements | AttendanceScanFailure;

export type AttendanceScanInput = {
  location: { lat: number; lng: number; accuracyM: number | null } | null;
};

export type AttendanceSettings = {
  // "HH:MM"
  autoCloseTime: string;
  repeatScanMinutes: number;
  geoRequired: boolean;
  geoRadiusM: number;
};
