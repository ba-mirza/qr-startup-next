"use client";
import { MenuActionKind } from "../../model/keys";
import { Alert, Button, NumberInput, Select, Stack, Switch, TextInput } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { errorKey, type MenuCategory, type MenuItem } from "../../api/menu";
import { useEdit } from "../../api/menu.queries";
import { itemSchema, type ItemValues } from "../../model/editor.schema";

const ItemForm = ({
  org,
  categories,
  item,
  onSaved,
}: {
  org: string;
  categories: MenuCategory[];
  item?: MenuItem;
  onSaved: () => void;
}) => {
  const t = useTranslations("menu");
  const save = useEdit(org);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ItemValues>({
    defaultValues: item ?? { name: "", categoryId: "", isAvailable: true },
    resolver: zodResolver(itemSchema),
  });
  return (
    <form
      onSubmit={handleSubmit((values) =>
        save.mutate({ kind: MenuActionKind.Item, id: item?.id, values }, { onSuccess: onSaved }),
      )}
    >
      <Stack>
        <TextInput
          label={t("editor.itemName")}
          {...register("name")}
          maxLength={100}
          error={errors.name && t("errors.name")}
          data-autofocus
        />
        <Controller
          control={control}
          name="categoryId"
          render={({ field }) => (
            <Select
              label={t("editor.category")}
              data={categories.map((c) => ({ value: c.id, label: c.name }))}
              value={field.value || null}
              onChange={(v) => field.onChange(v ?? "")}
              error={errors.categoryId && t("errors.category")}
              allowDeselect={false}
            />
          )}
        />
        <Controller
          control={control}
          name="price"
          render={({ field }) => (
            <NumberInput
              label={t("editor.price")}
              value={field.value ?? ""}
              onChange={field.onChange}
              allowNegative={false}
              decimalScale={2}
              error={errors.price && t("errors.price")}
            />
          )}
        />
        <Controller
          control={control}
          name="isAvailable"
          render={({ field }) => (
            <Switch
              label={t("editor.available")}
              checked={field.value}
              onChange={(e) => field.onChange(e.currentTarget.checked)}
            />
          )}
        />
        {save.isError && <Alert color="red">{t(`errors.${errorKey(save.error)}`)}</Alert>}
        <Button loading={save.isPending} type="submit">
          {t("editor.save")}
        </Button>
      </Stack>
    </form>
  );
};
export default ItemForm;
