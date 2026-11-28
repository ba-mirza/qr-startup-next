"use client";

import { Alert, Button, Input, Modal, Stack, TextInput } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { notifications } from "@mantine/notifications";
import { useTranslations } from "next-intl";
import { Controller, useForm } from "react-hook-form";

import {
  PointError,
  useCreatePointMutation,
  useUpdatePointMutation,
  type Point,
} from "@/entities/point";
import LocationPicker from "@/shared/ui/LocationPicker";

import { pointFormSchema, type PointFormValues } from "../../model/point-form.schema";

type Props = {
  organizationId: string;
  // null — создание новой точки.
  point: Point | null;
  opened: boolean;
  onClose: () => void;
};

type FieldErrorKey = "nameRequired" | "addressLong";

const PointFormModal = ({ organizationId, point, opened, onClose }: Props) => {
  const t = useTranslations("dashboard.points");
  const create = useCreatePointMutation(organizationId);
  const update = useUpdatePointMutation(organizationId);
  const mutation = point ? update : create;

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<PointFormValues>({
    resolver: zodResolver(pointFormSchema),
    values: {
      name: point?.name ?? "",
      address: point?.address ?? "",
      location:
        point?.latitude != null && point.longitude != null
          ? { lat: point.latitude, lng: point.longitude }
          : null,
    },
  });

  const fieldError = (message?: string) => message && t(`errors.${message as FieldErrorKey}`);

  const handleClose = () => {
    create.reset();
    update.reset();
    onClose();
  };

  const onSubmit = handleSubmit((values) => {
    const input = {
      name: values.name,
      address: values.address || null,
      latitude: values.location?.lat ?? null,
      longitude: values.location?.lng ?? null,
    };
    const onSuccess = () => {
      notifications.show({ color: "green", message: t("saved") });
      handleClose();
    };
    if (point) update.mutate({ id: point.id, input }, { onSuccess });
    else create.mutate(input, { onSuccess });
  });

  const errorKey = mutation.error instanceof PointError ? mutation.error.key : "unknown";

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={point ? t("form.editTitle") : t("form.createTitle")}
      centered
      size="lg"
    >
      <form onSubmit={onSubmit} noValidate>
        <Stack gap="md">
          {mutation.isError && <Alert color="red">{t(`errors.${errorKey}`)}</Alert>}
          <TextInput
            label={t("form.name")}
            placeholder={t("form.namePlaceholder")}
            data-autofocus
            error={fieldError(errors.name?.message)}
            {...register("name")}
          />
          <TextInput
            label={t("form.address")}
            placeholder={t("form.addressPlaceholder")}
            error={fieldError(errors.address?.message)}
            {...register("address")}
          />
          <Input.Wrapper label={t("form.location")} description={t("form.locationHint")}>
            <Controller
              control={control}
              name="location"
              render={({ field }) => (
                <LocationPicker
                  value={field.value}
                  onChange={field.onChange}
                  onAddressPick={(address) => setValue("address", address, { shouldDirty: true })}
                />
              )}
            />
          </Input.Wrapper>
          <Button type="submit" size="md" fullWidth loading={mutation.isPending}>
            {point ? t("form.save") : t("form.create")}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
};

export default PointFormModal;
