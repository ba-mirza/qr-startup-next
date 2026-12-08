"use client";
import { MenuActionKind } from "../../model/keys";
import { Alert, Button, Stack, TextInput } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { errorKey, type MenuCategory } from "../../api/menu";
import { useEdit } from "../../api/menu.queries";
import { categorySchema, type CategoryValues } from "../../model/editor.schema";

const CategoryForm = ({
  org,
  category,
  onSaved,
}: {
  org: string;
  category?: MenuCategory;
  onSaved: () => void;
}) => {
  const t = useTranslations("menu");
  const save = useEdit(org);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CategoryValues>({
    defaultValues: { name: category?.name ?? "" },
    resolver: zodResolver(categorySchema),
  });
  return (
    <form
      onSubmit={handleSubmit((values) =>
        save.mutate(
          { kind: MenuActionKind.Category, id: category?.id, values },
          { onSuccess: onSaved },
        ),
      )}
    >
      <Stack>
        <TextInput
          label={t("editor.categoryName")}
          {...register("name")}
          maxLength={100}
          error={errors.name && t("errors.name")}
          data-autofocus
        />
        {save.isError && <Alert color="red">{t(`errors.${errorKey(save.error)}`)}</Alert>}
        <Button loading={save.isPending} type="submit">
          {t("editor.save")}
        </Button>
      </Stack>
    </form>
  );
};
export default CategoryForm;
