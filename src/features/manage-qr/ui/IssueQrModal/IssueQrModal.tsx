"use client";

import { Alert, Button, Modal, Select, Stack, Text, TextInput } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { notifications } from "@mantine/notifications";
import { useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";

import type { Point } from "@/entities/point";
import { QrError, useIssueQrMutation, type QrPurposeOption } from "@/entities/qr";
import type { ModuleKey } from "@/shared/config/site";
import LinkButton from "@/shared/ui/LinkButton";
import { QrPerPoint } from "@/shared/config/qr";

import { issueQrSchema, toOptionValue, type IssueQrValues } from "../../model/issue-qr.schema";

type Props = {
  organizationId: string;
  slug: string;
  point: Point;
  // Только виды QR подключённых модулей.
  purposes: QrPurposeOption[];
  opened: boolean;
  onClose: () => void;
};

type FieldErrorKey = "purposeRequired" | "labelLong";

const IssueQrModal = ({ organizationId, slug, point, purposes, opened, onClose }: Props) => {
  const t = useTranslations("dashboard.qr");
  const tModules = useTranslations("landing.modules");
  const issue = useIssueQrMutation(organizationId);

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<IssueQrValues>({
    resolver: zodResolver(issueQrSchema),
    defaultValues: {
      option: purposes.length === 1 ? toOptionValue(purposes[0].module, purposes[0].purpose) : "",
      label: "",
    },
  });

  // У QR «один на точку» подписи нет: он один, отличать не от чего.
  const selectedOption = useWatch({ control, name: "option" });
  const selected = purposes.find(
    (item) => toOptionValue(item.module, item.purpose) === selectedOption,
  );
  const withLabel = selected?.perPoint !== QrPerPoint.Single;

  const fieldError = (message?: string) => message && t(`errors.${message as FieldErrorKey}`);

  const handleClose = () => {
    issue.reset();
    reset();
    onClose();
  };

  const onSubmit = handleSubmit((values) => {
    if (!selected) return;
    issue.mutate(
      {
        pointId: point.id,
        module: selected.module,
        purpose: selected.purpose,
        label: withLabel ? values.label || null : null,
      },
      {
        onSuccess: () => {
          notifications.show({ color: "green", message: t("issued") });
          handleClose();
        },
      },
    );
  });

  // Группы по модулю: у модуля может быть несколько видов QR.
  const groups = [...new Set(purposes.map((item) => item.module))].map((module: ModuleKey) => ({
    group: tModules(`${module}.title`),
    items: purposes
      .filter((item) => item.module === module)
      .map((item) => ({ value: toOptionValue(item.module, item.purpose), label: item.label })),
  }));

  const errorKey = issue.error instanceof QrError ? issue.error.key : "unknown";

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={t("issueTitle", { point: point.name })}
      centered
    >
      {purposes.length === 0 ? (
        <Stack gap="md" align="flex-start">
          <Text c="dimmed">{t("noModules")}</Text>
          <LinkButton href={`/dashboard/${slug}/modules`} variant="light">
            {t("toCatalog")}
          </LinkButton>
        </Stack>
      ) : (
        <form onSubmit={onSubmit} noValidate>
          <Stack gap="md">
            {issue.isError && <Alert color="red">{t(`errors.${errorKey}`)}</Alert>}
            <Controller
              control={control}
              name="option"
              render={({ field }) => (
                <Select
                  label={t("purpose")}
                  data={groups}
                  value={field.value || null}
                  onChange={(value) => field.onChange(value ?? "")}
                  error={fieldError(errors.option?.message)}
                  allowDeselect={false}
                  comboboxProps={{ withinPortal: true }}
                />
              )}
            />
            {withLabel && (
              <TextInput
                label={t("label")}
                placeholder={t("labelPlaceholder")}
                description={t("labelHint")}
                maxLength={60}
                error={fieldError(errors.label?.message)}
                {...register("label")}
              />
            )}
            <Button type="submit" size="md" fullWidth loading={issue.isPending}>
              {t("submit")}
            </Button>
          </Stack>
        </form>
      )}
    </Modal>
  );
};

export default IssueQrModal;
