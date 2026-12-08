"use client";
import { MenuActionKind } from "../../model/keys";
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
import { Pencil, QrCode, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import LinkButton from "@/shared/ui/LinkButton";
import type { ModulePageProps } from "@/shared/lib/module-contract";
import { errorKey, type MenuCategory, type MenuItem } from "../../api/menu";
import { useCatalog, useEdit } from "../../api/menu.queries";
import CategoryForm from "../CategoryForm";
import MenuImport from "../MenuImport";
import ItemForm from "../ItemForm";
import styles from "./MenuHome.module.sass";

type Editing =
  | { kind: typeof MenuActionKind.Item; value?: MenuItem }
  | { kind: typeof MenuActionKind.Category; value?: MenuCategory };

const MenuHome = ({ organization }: ModulePageProps) => {
  const org = organization.id;
  const t = useTranslations("menu");
  const fmt = useFormatter();
  const catalog = useCatalog(org);
  const remove = useEdit(org);
  const [editing, setEditing] = useState<Editing | null>(null);
  const close = () => setEditing(null);
  const confirmDelete = (
    kind: typeof MenuActionKind.DeleteCategory | typeof MenuActionKind.DeleteItem,
    id: string,
    name: string,
  ) =>
    modals.openConfirmModal({
      title: t("editor.deleteTitle", { name }),
      labels: { confirm: t("editor.delete"), cancel: t("editor.cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => remove.mutate({ kind, id }),
    });
  if (catalog.isPending) return <Loader />;
  if (catalog.isError)
    return (
      <Alert color="red">
        {t(`errors.${errorKey(catalog.error)}`)}{" "}
        <Button variant="subtle" onClick={() => catalog.refetch()}>
          {t("retry")}
        </Button>
      </Alert>
    );
  const categories = catalog.data;
  const actions = (entry: Editing) => {
    const value = entry.value;
    if (!value) return null;
    return (
      <Group gap="xs" wrap="nowrap">
        <ActionIcon
          variant="subtle"
          aria-label={t("editor.editName", { name: value.name })}
          onClick={() => setEditing(entry)}
        >
          <Pencil size={17} />
        </ActionIcon>
        <ActionIcon
          variant="subtle"
          color="red"
          disabled={entry.kind === MenuActionKind.Category && Boolean(entry.value?.items.length)}
          loading={remove.isPending && remove.variables?.id === value.id}
          aria-label={t("editor.deleteTitle", { name: value.name })}
          onClick={() =>
            confirmDelete(
              entry.kind === MenuActionKind.Category
                ? MenuActionKind.DeleteCategory
                : MenuActionKind.DeleteItem,
              value.id,
              value.name,
            )
          }
        >
          <Trash2 size={17} />
        </ActionIcon>
      </Group>
    );
  };
  return (
    <Stack className={styles.editor}>
      <Group justify="flex-end">
        <MenuImport org={org} />
        <LinkButton
          href={`/dashboard/${organization.slug}/points`}
          variant="light"
          leftSection={<QrCode size={18} />}
        >
          {t("editor.tableCodes")}
        </LinkButton>
      </Group>
      {remove.isError && <Alert color="red">{t(`errors.${errorKey(remove.error)}`)}</Alert>}
      {!categories.length && <Text c="dimmed">{t("editor.empty")}</Text>}
      {categories.map((c) => (
        <Card key={c.id} withBorder>
          <Group justify="space-between" wrap="nowrap">
            <Title order={2} size="h4">
              {c.name}
            </Title>
            {actions({ kind: MenuActionKind.Category, value: c })}
          </Group>
          {!c.items.length && (
            <Text c="dimmed" size="sm" mt="xs">
              {t("editor.emptyCategory")}
            </Text>
          )}
          {c.items.map((i) => (
            <Group key={i.id} className={styles.editor__row} justify="space-between" wrap="nowrap">
              <div>
                <Text>{i.name}</Text>
                <Text size="sm" c="dimmed">
                  {fmt.number(i.price, { style: "currency", currency: "KZT" })}
                </Text>
                {!i.isAvailable && <Badge color="gray">{t("editor.hidden")}</Badge>}
              </div>
              {actions({ kind: MenuActionKind.Item, value: i })}
            </Group>
          ))}
        </Card>
      ))}
      <Group className={styles.editor__actions}>
        <Button variant="light" onClick={() => setEditing({ kind: MenuActionKind.Category })}>
          {t("editor.addCategory")}
        </Button>
        <Button
          disabled={!categories.length}
          onClick={() => setEditing({ kind: MenuActionKind.Item })}
        >
          {t("editor.addItem")}
        </Button>
      </Group>
      <Modal
        opened={!!editing}
        onClose={close}
        centered
        title={
          editing?.value
            ? t("editor.editName", { name: editing.value.name })
            : t(editing?.kind === MenuActionKind.Item ? "editor.addItem" : "editor.addCategory")
        }
      >
        {editing?.kind === MenuActionKind.Category && (
          <CategoryForm org={org} category={editing.value} onSaved={close} />
        )}
        {editing?.kind === MenuActionKind.Item && (
          <ItemForm org={org} categories={categories} item={editing.value} onSaved={close} />
        )}
      </Modal>
    </Stack>
  );
};
export default MenuHome;
