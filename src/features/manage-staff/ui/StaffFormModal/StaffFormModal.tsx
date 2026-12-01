"use client";

import { Alert, Button, Modal, Select, Stack, TextInput } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";

import type { Point } from "@/entities/point";
import { StaffError, useCreateStaffMutation, type StaffCredentials } from "@/entities/staff";
import type { ModuleKey } from "@/shared/config/site";
import { toLogin } from "@/shared/lib/translit";
import { StaffSecretKind } from "@/shared/config/staff";

import { staffFormSchema, type StaffFormValues } from "../../model/staff-form.schema";

type Props = {
  organizationId: string;
  module: ModuleKey;
  secretKind: StaffSecretKind;
  needsPoint: boolean;
  points: Point[];
  opened: boolean;
  onClose: () => void;
  onCreated: (credentials: StaffCredentials) => void;
};

type FieldErrorKey = "nameRequired" | "loginFormat" | "pointRequired";

const StaffFormModal = ({
  organizationId,
  module,
  secretKind,
  needsPoint,
  points,
  opened,
  onClose,
  onCreated,
}: Props) => {
  const t = useTranslations("staff.manager");
  const create = useCreateStaffMutation(organizationId, module);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    getFieldState,
    formState: { errors },
  } = useForm<StaffFormValues>({
    resolver: zodResolver(staffFormSchema(needsPoint)),
    defaultValues: { name: "", login: "", pointId: "" },
  });

  const fieldError = (message?: string) => message && t(`errors.${message as FieldErrorKey}`);

  const handleClose = () => {
    create.reset();
    reset();
    onClose();
  };

  const onSubmit = handleSubmit((values) =>
    create.mutate(
      {
        name: values.name,
        login: values.login,
        secretKind,
        pointId: values.pointId || null,
      },
      {
        onSuccess: (credentials) => {
          handleClose();
          onCreated(credentials);
        },
      },
    ),
  );

  const errorKey = create.error instanceof StaffError ? create.error.key : "unknown";

  return (
    <Modal opened={opened} onClose={handleClose} title={t("form.title")} centered>
      <form onSubmit={onSubmit} noValidate>
        <Stack gap="md">
          {create.isError && <Alert color="red">{t(`errors.${errorKey}`)}</Alert>}
          <TextInput
            label={t("form.name")}
            placeholder={t("form.namePlaceholder")}
            data-autofocus
            error={fieldError(errors.name?.message)}
            {...register("name", {
              // Логин подсказываем из имени, пока владелец не правил его сам.
              onChange: (event) => {
                if (!getFieldState("login").isDirty) setValue("login", toLogin(event.target.value));
              },
            })}
          />
          <TextInput
            label={t("form.login")}
            description={t("form.loginHint")}
            autoCapitalize="none"
            spellCheck={false}
            error={fieldError(errors.login?.message)}
            {...register("login")}
          />
          {needsPoint && (
            <Controller
              control={control}
              name="pointId"
              render={({ field }) => (
                <Select
                  label={t("form.point")}
                  data={points
                    .filter((point) => point.isActive)
                    .map((point) => ({ value: point.id, label: point.name }))}
                  value={field.value || null}
                  onChange={(value) => field.onChange(value ?? "")}
                  error={fieldError(errors.pointId?.message)}
                  allowDeselect={false}
                  comboboxProps={{ withinPortal: true }}
                />
              )}
            />
          )}
          <Button type="submit" size="md" fullWidth loading={create.isPending}>
            {t("form.submit")}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
};

export default StaffFormModal;
