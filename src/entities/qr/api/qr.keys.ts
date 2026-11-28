export const qrQueryKeys = {
  root: ["qr-codes"] as const,
  forOrganization: (organizationId: string) =>
    [...qrQueryKeys.root, "organization", organizationId] as const,
};
