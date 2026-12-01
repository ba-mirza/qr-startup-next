import type { QrPerPoint } from "@/shared/config/qr";
import type { ModuleKey } from "@/shared/config/site";

export type QrCode = {
  id: string;
  pointId: string | null;
  module: ModuleKey;
  purpose: string;
  label: string | null;
  token: string;
  isActive: boolean;
  createdAt: string;
};

export type QrIssueInput = {
  pointId: string;
  module: ModuleKey;
  purpose: string;
  label: string | null;
};

// Вид QR, который предлагает модуль: подпись берётся из <module>.json → qr.<purpose>.
export type QrPurposeOption = {
  module: ModuleKey;
  purpose: string;
  label: string;
  perPoint: QrPerPoint;
};

export type ResolvedQr = { module: ModuleKey; purpose: string };
