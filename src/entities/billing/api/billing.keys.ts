export const billingQueryKeys = {
  root: ["billing"] as const,
  plans: () => [...billingQueryKeys.root, "plans"] as const,
  subscriptions: (organizationId: string) =>
    [...billingQueryKeys.root, "subscriptions", organizationId] as const,
  invoices: (organizationId: string) =>
    [...billingQueryKeys.root, "invoices", organizationId] as const,
};
