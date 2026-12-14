import { StatsGroup, StatsPeriod } from "./keys";
import type { FeedbackResponsesFilter, FeedbackStatsFilter } from "./types";

// Начальные фильтры: те же значения — в SSR-prefetch и в состоянии экрана, иначе ключи
// запроса разойдутся и данные загрузятся дважды.
export const DEFAULT_STATS_FILTER: FeedbackStatsFilter = {
  period: StatsPeriod.Month,
  pointId: null,
  qrCodeId: null,
  group: StatsGroup.Point,
};

export const DEFAULT_RESPONSES_FILTER: FeedbackResponsesFilter = {
  pointId: null,
  qrCodeId: null,
  unresolvedOnly: false,
};
