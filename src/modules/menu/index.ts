import { QrPerPoint } from "@/shared/config/qr";
import { ModuleKey } from "@/shared/config/site";
import type { ModuleDefinition } from "@/shared/lib/module-contract";
import { MenuQrPurpose, MenuSegment } from "./model/keys";
import { MenuCatalogPage, MenuCallsPage, MenuPublicPage } from "./ui/pages";

export const menuModule: ModuleDefinition<MenuSegment, MenuQrPurpose> = {
  key: ModuleKey.Menu,
  nav: [MenuSegment.Home, MenuSegment.Calls],
  qrPurposes: [{ purpose: MenuQrPurpose.Table, perPoint: QrPerPoint.Many }],
  pages: { [MenuSegment.Home]: MenuCatalogPage, [MenuSegment.Calls]: MenuCallsPage },
  publicPage: MenuPublicPage,
};
