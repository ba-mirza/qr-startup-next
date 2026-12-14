import { z } from "zod";

import { FEEDBACK_LIMITS, QuestionKind } from "./keys";

const optionSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1, "optionLabel").max(FEEDBACK_LIMITS.optionMax, "optionLabel"),
});

export const questionSchema = z
  .object({
    kind: z.enum([QuestionKind.Rating, QuestionKind.Choice, QuestionKind.Text]),
    title: z.string().trim().min(1, "title").max(FEEDBACK_LIMITS.titleMax, "title"),
    isRequired: z.boolean(),
    options: z.array(optionSchema),
  })
  .superRefine((value, ctx) => {
    if (value.kind !== QuestionKind.Choice) return;
    if (
      value.options.length < FEEDBACK_LIMITS.optionsMin ||
      value.options.length > FEEDBACK_LIMITS.optionsMax
    ) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "optionsCount" });
    }
    // Пустые варианты уже подсвечены своей ошибкой — в повторы их не считаем.
    const labels = value.options.map((option) => option.label.trim().toLowerCase()).filter(Boolean);
    if (new Set(labels).size !== labels.length) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "optionsUnique" });
    }
  });

export type QuestionValues = z.infer<typeof questionSchema>;
