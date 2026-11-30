"use client";

import { Alert, Button, Card, Loader, NumberInput, Stack, TextInput, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";

import type { ModulePageProps } from "@/shared/lib/module-contract";

import { AttendanceError } from "../../api/attendance";
import {
  useAttendanceSettingsQuery,
  useSaveAttendanceSettingsMutation,
} from "../../api/attendance.queries";
import {
  attendanceSettingsSchema,
  type AttendanceSettingsValues,
} from "../../model/settings.schema";
import type { AttendanceSettings as Settings } from "../../model/types";

type FieldErrorKey = "timeInvalid" | "minutesRange";

type FormProps = { organizationId: string; initial: Settings };

const SettingsForm = ({ organizationId, initial }: FormProps) => {
  const t = useTranslations("attendance.settings");
  const save = useSaveAttendanceSettingsMutation(organizationId);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isDirty },
    reset,
  } = useForm<AttendanceSettingsValues>({
    resolver: zodResolver(attendanceSettingsSchema),
    defaultValues: initial,
  });

  const fieldError = (message?: string) => message && t(`errors.${message as FieldErrorKey}`);
  const errorKey = save.error instanceof AttendanceError ? save.error.key : "unknown";

  const onSubmit = handleSubmit((values) =>
    save.mutate(values, {
      onSuccess: () => {
        reset(values);
        notifications.show({ color: "green", message: t("saved") });
      },
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate>
      <Stack gap="md">
        {save.isError && <Alert color="red">{t(`errors.${errorKey}`)}</Alert>}
        <TextInput
          type="time"
          label={t("autoCloseTime")}
          description={t("autoCloseTimeHint")}
          error={fieldError(errors.autoCloseTime?.message)}
          {...register("autoCloseTime")}
        />
        <Controller
          control={control}
          name="repeatScanMinutes"
          render={({ field }) => (
            <NumberInput
              label={t("repeatScanMinutes")}
              description={t("repeatScanMinutesHint")}
              min={0}
              max={120}
              allowDecimal={false}
              allowNegative={false}
              value={field.value}
              onChange={(value) => field.onChange(typeof value === "number" ? value : Number.NaN)}
              onBlur={field.onBlur}
              error={fieldError(errors.repeatScanMinutes?.message)}
            />
          )}
        />
        <Button type="submit" loading={save.isPending} disabled={!isDirty} fullWidth>
          {t("save")}
        </Button>
      </Stack>
    </form>
  );
};

// Настройки модуля. Строки в базе может не быть — форма показывает значения по умолчанию.
const AttendanceSettings = ({ organization }: ModulePageProps) => {
  const t = useTranslations("attendance.settings");
  const { data, isPending, isError } = useAttendanceSettingsQuery(organization.id);

  return (
    <Stack gap="lg" maw={480}>
      <Title order={1} size="h2">
        {t("title")}
      </Title>
      <Card withBorder radius="lg" padding="lg">
        {isPending && <Loader />}
        {isError && <Alert color="red">{t("errors.unknown")}</Alert>}
        {data && <SettingsForm organizationId={organization.id} initial={data} />}
      </Card>
    </Stack>
  );
};

export default AttendanceSettings;
