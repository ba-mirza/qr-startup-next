"use client";

import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { ArrowDown, ArrowUp, EyeOff, Pencil, Plus, QrCode, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import type { ModulePageProps } from "@/shared/lib/module-contract";
import LinkButton from "@/shared/ui/LinkButton";

import { feedbackErrorKey } from "../../api/feedback";
import {
  useFeedbackQuestionsQuery,
  useReorderQuestionsMutation,
  useSaveQuestionsMutation,
  useSetQuestionActiveMutation,
} from "../../api/feedback.queries";
import { FEEDBACK_LIMITS, QuestionKind } from "../../model/keys";
import { SURVEY_TEMPLATE } from "../../model/template";
import type { FeedbackQuestion } from "../../model/types";
import QuestionForm from "../QuestionForm";
import styles from "./FeedbackQuestions.module.sass";

// null — модалка закрыта, "new" — новый вопрос, иначе — редактируемый вопрос.
type Editing = FeedbackQuestion | "new" | null;

// Редактор опроса: вопросы в порядке показа гостю.
const FeedbackQuestions = ({ organization }: ModulePageProps) => {
  const t = useTranslations("feedback");
  const questions = useFeedbackQuestionsQuery(organization.id);
  const saveTemplate = useSaveQuestionsMutation(organization.id);
  const reorder = useReorderQuestionsMutation(organization.id);
  const setActive = useSetQuestionActiveMutation(organization.id);
  const [editing, setEditing] = useState<Editing>(null);

  if (questions.isPending) return <Loader />;
  if (questions.isError) {
    return (
      <Alert color="red">
        {t(`errors.${feedbackErrorKey(questions.error)}`)}{" "}
        <Button variant="subtle" size="compact-sm" onClick={() => questions.refetch()}>
          {t("retry")}
        </Button>
      </Alert>
    );
  }

  const active = questions.data.filter((question) => question.isActive);
  const atLimit = active.length >= FEEDBACK_LIMITS.questions;
  const mutationError = [saveTemplate, reorder, setActive].find((m) => m.isError)?.error ?? null;

  const applyTemplate = () =>
    saveTemplate.mutate(
      SURVEY_TEMPLATE.map((item) => ({
        kind: item.kind,
        title: t(`template.${item.key}.title`),
        isRequired: item.required,
        options:
          item.key === "found"
            ? item.options.map((option) => ({ label: t(`template.found.options.${option}`) }))
            : item.key === "recommend"
              ? item.options.map((option) => ({
                  label: t(`template.recommend.options.${option}`),
                }))
              : [],
      })),
    );

  const move = (index: number, shift: -1 | 1) => {
    const ids = active.map((question) => question.id);
    const target = index + shift;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate(ids);
  };

  const confirmDisable = (question: FeedbackQuestion) =>
    modals.openConfirmModal({
      title: t("questions.disableTitle", { title: question.title }),
      children: <Text size="sm">{t("questions.disableText")}</Text>,
      labels: { confirm: t("questions.disableConfirm"), cancel: t("questions.cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => setActive.mutate({ id: question.id, isActive: false }),
    });

  return (
    <Stack gap="lg">
      <Group justify="space-between" gap="sm">
        <Text c="dimmed" size="sm">
          {t("questions.intro")}
        </Text>
        <LinkButton
          href={`/dashboard/${organization.slug}/points`}
          variant="light"
          leftSection={<QrCode size={18} />}
        >
          {t("questions.qrCodes")}
        </LinkButton>
      </Group>

      {mutationError && <Alert color="red">{t(`errors.${feedbackErrorKey(mutationError)}`)}</Alert>}

      {!active.length ? (
        <Card withBorder>
          <Stack align="flex-start">
            <Text>{t("questions.empty")}</Text>
            <Group gap="sm">
              <Button
                leftSection={<Sparkles size={16} />}
                loading={saveTemplate.isPending}
                onClick={applyTemplate}
              >
                {t("questions.template")}
              </Button>
              <Button
                variant="default"
                leftSection={<Plus size={16} />}
                onClick={() => setEditing("new")}
              >
                {t("questions.add")}
              </Button>
            </Group>
          </Stack>
        </Card>
      ) : (
        <Stack gap="sm">
          {active.map((question, index) => (
            <Card key={question.id} withBorder>
              <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                <Stack gap={6} className={styles.questions__body}>
                  <Title order={2} size="h5" className={styles.questions__title}>
                    {index + 1}. {question.title}
                  </Title>
                  <Group gap={6}>
                    <Badge variant="light" color="gray">
                      {t(`kind.${question.kind}`)}
                    </Badge>
                    <Badge variant="light" color={question.isRequired ? "brand" : "gray"}>
                      {question.isRequired ? t("questions.required") : t("questions.optional")}
                    </Badge>
                  </Group>
                  {question.kind === QuestionKind.Choice && (
                    <Text size="sm" c="dimmed" className={styles.questions__options}>
                      {question.options
                        .filter((option) => option.isActive)
                        .map((option) => option.label)
                        .join(" · ")}
                    </Text>
                  )}
                </Stack>
                <Group gap={2} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={t("questions.moveUp")}
                    disabled={index === 0 || reorder.isPending}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp size={17} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={t("questions.moveDown")}
                    disabled={index === active.length - 1 || reorder.isPending}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown size={17} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label={t("questions.edit")}
                    onClick={() => setEditing(question)}
                  >
                    <Pencil size={17} />
                  </ActionIcon>
                  <ActionIcon
                    variant="subtle"
                    color="red"
                    aria-label={t("questions.disable")}
                    loading={setActive.isPending && setActive.variables?.id === question.id}
                    onClick={() => confirmDisable(question)}
                  >
                    <EyeOff size={17} />
                  </ActionIcon>
                </Group>
              </Group>
            </Card>
          ))}
          <Group>
            <Button
              leftSection={<Plus size={16} />}
              disabled={atLimit}
              onClick={() => setEditing("new")}
            >
              {t("questions.add")}
            </Button>
            {atLimit && (
              <Text size="sm" c="dimmed">
                {t("questions.limit", { count: FEEDBACK_LIMITS.questions })}
              </Text>
            )}
          </Group>
        </Stack>
      )}

      <Modal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? t("questions.newTitle") : t("questions.editTitle")}
      >
        {editing !== null && (
          <QuestionForm
            key={editing === "new" ? "new" : editing.id}
            organizationId={organization.id}
            question={editing === "new" ? undefined : editing}
            onSaved={() => setEditing(null)}
          />
        )}
      </Modal>
    </Stack>
  );
};

export default FeedbackQuestions;
