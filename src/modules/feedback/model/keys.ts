import { HOME_SEGMENT } from "@/shared/lib/module-contract";
import type { ValueOf } from "@/shared/lib/types";

export const FeedbackSegment = {
  Home: HOME_SEGMENT,
} as const;

export type FeedbackSegment = ValueOf<typeof FeedbackSegment>;

export const FeedbackQrPurpose = {
  Review: "review",
} as const;

export type FeedbackQrPurpose = ValueOf<typeof FeedbackQrPurpose>;
