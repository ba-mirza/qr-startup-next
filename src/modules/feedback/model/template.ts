import { QuestionKind } from "./keys";

// Шаблон опроса для первого запуска. Тексты — ключи feedback.template.*, перевод в UI.
export const SURVEY_TEMPLATE = [
  { kind: QuestionKind.Rating, key: "service", required: true, options: [] },
  { kind: QuestionKind.Choice, key: "found", required: true, options: ["yes", "partly", "no"] },
  { kind: QuestionKind.Choice, key: "recommend", required: true, options: ["yes", "no"] },
  { kind: QuestionKind.Text, key: "improve", required: false, options: [] },
] as const;
