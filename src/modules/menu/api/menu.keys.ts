export const menuKeys = {
  catalog: (org: string) => ["menu", org, "catalog"] as const,
  calls: (org: string) => ["menu", org, "calls"] as const,
  public: (token?: string) =>
    token ? (["menu", "public", token] as const) : (["menu", "public"] as const),
};
