import { ModuleKey } from "@/shared/config/site";

export const attendanceQueryKeys = {
  root: [ModuleKey.Attendance] as const,
  journal: (organizationId: string, day: string | null) =>
    [...attendanceQueryKeys.root, "journal", organizationId, day ?? "today"] as const,
  selfies: (paths: string[]) => [...attendanceQueryKeys.root, "selfies", ...paths] as const,
  settings: (organizationId: string) =>
    [...attendanceQueryKeys.root, "settings", organizationId] as const,
};
