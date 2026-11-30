import type { ModuleKey } from "@/shared/config/site";

export const staffQueryKeys = {
  root: ["staff"] as const,
  forModule: (organizationId: string, module: ModuleKey) =>
    [...staffQueryKeys.root, "organization", organizationId, module] as const,
};
