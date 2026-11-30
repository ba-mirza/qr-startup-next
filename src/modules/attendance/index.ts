import type { ModuleDefinition } from "@/shared/lib/module-contract";

import AttendanceEmployees from "./ui/AttendanceEmployees";
import AttendanceHome from "./ui/AttendanceHome";
import AttendancePublic from "./ui/AttendancePublic";
import AttendanceSettings from "./ui/AttendanceSettings";
import AttendanceStaff from "./ui/AttendanceStaff";

export const attendanceModule: ModuleDefinition = {
  key: "attendance",
  nav: ["home", "employees", "settings"],
  qrPurposes: [{ purpose: "check_in", perPoint: "single" }],
  pages: { home: AttendanceHome, employees: AttendanceEmployees, settings: AttendanceSettings },
  publicPage: AttendancePublic,
  staff: { secret: "password", needsPoint: false, page: AttendanceStaff },
};
