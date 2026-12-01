import { QrPerPoint } from "@/shared/config/qr";
import { ModuleKey } from "@/shared/config/site";
import type { ModuleDefinition } from "@/shared/lib/module-contract";

import { FeedbackQrPurpose, FeedbackSegment } from "./model/keys";
import FeedbackHome from "./ui/FeedbackHome";
import FeedbackPublic from "./ui/FeedbackPublic";

export const feedbackModule: ModuleDefinition<FeedbackSegment, FeedbackQrPurpose> = {
  key: ModuleKey.Feedback,
  nav: [FeedbackSegment.Home],
  qrPurposes: [{ purpose: FeedbackQrPurpose.Review, perPoint: QrPerPoint.Single }],
  pages: { [FeedbackSegment.Home]: FeedbackHome },
  publicPage: FeedbackPublic,
};
