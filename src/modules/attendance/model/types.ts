export type AttendanceShift = {
  id: string;
  checkInAt: string;
  checkInPointName: string;
  checkOutAt: string | null;
  checkOutPointName: string | null;
  // Смену закрыла система по времени автозакрытия: сотрудник забыл отметить уход.
  autoClosed: boolean;
};

export type AttendanceJournalShift = AttendanceShift & { staffId: string; staffName: string };

export type AttendanceJournal = {
  day: string;
  today: string;
  timezone: string;
  shifts: AttendanceJournalShift[];
};

export type AttendanceMyShifts = { timezone: string; shifts: AttendanceShift[] };

export type AttendanceScanResult =
  | {
      ok: true;
      action: "check_in" | "check_out" | "already_in" | "already_out";
      staffName: string;
      pointName: string;
      timezone: string;
      checkInAt: string;
      checkOutAt: string | null;
    }
  | {
      ok: false;
      error: "qrInvalid" | "moduleInactive" | "notSignedIn" | "unknown";
      organizationSlug: string | null;
    };

export type AttendanceSettings = {
  // "HH:MM"
  autoCloseTime: string;
  repeatScanMinutes: number;
};
