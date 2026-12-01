import { QrPerPoint } from "@/shared/config/qr";
import { ModuleKey } from "@/shared/config/site";
import { StaffSecretKind } from "@/shared/config/staff";
import type { ModuleDefinition } from "@/shared/lib/module-contract";

import { AttendanceQrPurpose, AttendanceSegment } from "./model/keys";
import AttendanceEmployees from "./ui/AttendanceEmployees";
import AttendanceHome from "./ui/AttendanceHome";
import AttendancePublic from "./ui/AttendancePublic";
import AttendanceSettings from "./ui/AttendanceSettings";
import AttendanceStaff from "./ui/AttendanceStaff";

export const attendanceModule: ModuleDefinition<AttendanceSegment, AttendanceQrPurpose> = {
  key: ModuleKey.Attendance,
  nav: [AttendanceSegment.Home, AttendanceSegment.Employees, AttendanceSegment.Settings],
  qrPurposes: [{ purpose: AttendanceQrPurpose.CheckIn, perPoint: QrPerPoint.Single }],
  pages: {
    [AttendanceSegment.Home]: AttendanceHome,
    [AttendanceSegment.Employees]: AttendanceEmployees,
    [AttendanceSegment.Settings]: AttendanceSettings,
  },
  publicPage: AttendancePublic,
  staff: { secret: StaffSecretKind.Password, needsPoint: false, page: AttendanceStaff },
};
