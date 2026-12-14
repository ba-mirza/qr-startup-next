import { QrPerPoint } from "@/shared/config/qr";
import { ModuleKey } from "@/shared/config/site";
import type { ModuleDefinition } from "@/shared/lib/module-contract";

import { FeedbackQrPurpose, FeedbackSegment } from "./model/keys";
import {
  FeedbackPublicPage,
  FeedbackQuestionsPage,
  FeedbackResponsesPage,
  FeedbackStatsPage,
} from "./ui/pages";

export const feedbackModule: ModuleDefinition<FeedbackSegment, FeedbackQrPurpose> = {
  key: ModuleKey.Feedback,
  nav: [FeedbackSegment.Home, FeedbackSegment.Responses, FeedbackSegment.Questions],
  // Несколько QR на точку с подписью («Касса 1», «Зал»): в статистике их можно сравнить.
  qrPurposes: [{ purpose: FeedbackQrPurpose.Review, perPoint: QrPerPoint.Many }],
  pages: {
    [FeedbackSegment.Home]: FeedbackStatsPage,
    [FeedbackSegment.Responses]: FeedbackResponsesPage,
    [FeedbackSegment.Questions]: FeedbackQuestionsPage,
  },
  publicPage: FeedbackPublicPage,
};
