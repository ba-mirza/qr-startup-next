"use client";

import {
  ActionIcon,
  Alert,
  Button,
  Group,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";

import { feedbackErrorKey } from "../../api/feedback";
import { useSaveQuestionsMutation } from "../../api/feedback.queries";
import { FEEDBACK_LIMITS, QuestionKind } from "../../model/keys";
import { questionSchema, type QuestionValues } from "../../model/question.schema";
import type { FeedbackQuestion } from "../../model/types";

type Props = {
  organizationId: string;
  question?: FeedbackQuestion;
  onSaved: () => void;
};

type FieldErrorKey = "title" | "optionLabel" | "optionsCount" | "optionsUnique";

const kinds = Object.values(QuestionKind);

const toValues = (question?: FeedbackQuestion): QuestionValues =>
  question
    ? {
        kind: question.kind,
        title: question.title,
        isRequired: question.isRequired,
        options: question.options
          .filter((option) => option.isActive)
          .map((option) => ({ id: option.id, label: option.label })),
      }
    : { kind: QuestionKind.Rating, title: "", isRequired: true, options: [] };

const QuestionForm = ({ organizationId, question, onSaved }: Props) => {
  const t = useTranslations("feedback");
  const save = useSaveQuestionsMutation(organizationId);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<QuestionValues>({
    defaultValues: toValues(question),
    resolver: zodResolver(questionSchema),
  });
  const options = useFieldArray({ control, name: "options" });
  const kind = useWatch({ control, name: "kind" });
  const fieldError = (message?: string) => message && t(`errors.${message as FieldErrorKey}`);

  return (
    <form
      onSubmit={handleSubmit((values) =>
        save.mutate([{ ...values, id: question?.id }], { onSuccess: onSaved }),
      )}
    >
      <Stack>
        <Controller
          control={control}
          name="kind"
          render={({ field }) => (
            <Stack gap={4}>
              <Text size="sm" fw={500}>
                {t("form.kind")}
              </Text>
              <SegmentedControl
                fullWidth
                data={kinds.map((value) => ({ value, label: t(`kind.${value}`) }))}
                value={field.value}
                disabled={Boolean(question)}
                onChange={(next) => {
                  const value = kinds.find((item) => item === next);
                  if (!value) return;
                  field.onChange(value);
                  if (value === QuestionKind.Choice && !options.fields.length) {
                    options.replace([{ label: "" }, { label: "" }]);
                  }
                }}
              />
              {question && (
                <Text size="xs" c="dimmed">
                  {t("form.kindLocked")}
                </Text>
              )}
            </Stack>
          )}
        />
        <TextInput
          label={t("form.title")}
          placeholder={t("form.titlePlaceholder")}
          maxLength={FEEDBACK_LIMITS.titleMax}
          error={fieldError(errors.title?.message)}
          data-autofocus
          {...register("title")}
        />
        <Controller
          control={control}
          name="isRequired"
          render={({ field }) => (
            <Switch
              label={t("form.required")}
              checked={field.value}
              onChange={(event) => field.onChange(event.currentTarget.checked)}
            />
          )}
        />
        {kind === QuestionKind.Choice && (
          <Stack gap="xs">
            <Text size="sm" fw={500}>
              {t("form.options")}
            </Text>
            <Text size="xs" c="dimmed">
              {t("questions.targetHint")}
            </Text>
            {options.fields.map((field, index) => (
              <Group key={field.id} gap="xs" wrap="nowrap" align="flex-start">
                <TextInput
                  flex={1}
                  aria-label={t("form.option", { number: index + 1 })}
                  placeholder={t("form.option", { number: index + 1 })}
                  maxLength={FEEDBACK_LIMITS.optionMax}
                  error={fieldError(errors.options?.[index]?.label?.message)}
                  {...register(`options.${index}.label`)}
                />
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="lg"
                  aria-label={t("form.removeOption", { number: index + 1 })}
                  disabled={options.fields.length <= FEEDBACK_LIMITS.optionsMin}
                  onClick={() => options.remove(index)}
                >
                  <X size={16} />
                </ActionIcon>
              </Group>
            ))}
            {errors.options?.message && (
              <Text size="xs" c="red">
                {fieldError(errors.options.message)}
              </Text>
            )}
            {errors.options?.root?.message && (
              <Text size="xs" c="red">
                {fieldError(errors.options.root.message)}
              </Text>
            )}
            <Button
              variant="subtle"
              leftSection={<Plus size={16} />}
              disabled={options.fields.length >= FEEDBACK_LIMITS.optionsMax}
              onClick={() => options.append({ label: "" })}
              justify="flex-start"
            >
              {t("form.addOption")}
            </Button>
          </Stack>
        )}
        {save.isError && <Alert color="red">{t(`errors.${feedbackErrorKey(save.error)}`)}</Alert>}
        <Button type="submit" loading={save.isPending}>
          {t("form.save")}
        </Button>
      </Stack>
    </form>
  );
};

export default QuestionForm;
