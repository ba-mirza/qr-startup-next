export const pointQueryKeys = {
  root: ["points"] as const,
  forOrganization: (organizationId: string) =>
    [...pointQueryKeys.root, "organization", organizationId] as const,
};
