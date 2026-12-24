"use client";
import { useRef, useState } from "react";
import { Alert, Button, FileInput, Modal, Select, Stack, Table, Text } from "@mantine/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { errorKey } from "../../api/menu";
import { useMenuImport } from "../../api/menu.queries";
import {
  guessMapping,
  importFields,
  mapMenu,
  mappingSchema,
  readMenuFile,
  type ImportRow,
  type Mapping,
  type MenuSheet,
} from "../../model/import-menu";

type Book = Awaited<ReturnType<typeof readMenuFile>>;

const PREVIEW_ROWS = 5;
const SHOWN_ERRORS = 10;
const emptySheet: MenuSheet = { headers: [], rows: [] };

const ImportForm = ({
  saving,
  saveError,
  onFileChange,
  onSubmit,
}: {
  saving: boolean;
  saveError: Error | null;
  onFileChange: () => void;
  onSubmit: (items: ImportRow[]) => void;
}) => {
  const t = useTranslations("menu.import");
  const tErrors = useTranslations("menu.errors");
  const resetFile = useRef<() => void>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [book, setBook] = useState<Book>();
  const [sheetName, setSheetName] = useState("");
  const [sheet, setSheet] = useState(emptySheet);
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Mapping>({
    defaultValues: guessMapping([]),
    resolver: zodResolver(mappingSchema),
  });
  const [category, name, price, available] = useWatch({
    control,
    name: ["category", "name", "price", "available"],
  });

  const selectSheet = (source: Book, nextName: string) => {
    setSheetName(nextName);
    setFailed(false);
    try {
      const next = source.sheet(nextName);
      setSheet(next);
      reset(guessMapping(next.headers));
    } catch {
      setSheet(emptySheet);
      setFailed(true);
    }
  };
  const load = async (file: File | null) => {
    // Иначе браузер не сообщит о повторном выборе исправленного файла с тем же именем.
    resetFile.current?.();
    setSheet(emptySheet);
    setBook(undefined);
    setFailed(false);
    onFileChange();
    if (!file) return;
    setLoading(true);
    try {
      const source = await readMenuFile(file);
      setBook(source);
      selectSheet(source, source.names[0]);
    } catch {
      setFailed(true);
    }
    setLoading(false);
  };

  const result = mapMenu(sheet.rows, { category, name, price, available });
  const options = sheet.headers.map((label, index) => ({
    value: String(index),
    label: label || t("column", { number: index + 1 }),
  }));
  return (
    <form onSubmit={handleSubmit(() => onSubmit(result.items))}>
      <Stack>
        <FileInput
          label={t("file")}
          description={t("hint")}
          accept=".xlsx,.xls,.ods,.csv,.tsv"
          disabled={loading || saving}
          resetRef={resetFile}
          onChange={load}
        />
        {book && book.names.length > 1 && (
          <Select
            label={t("sheet")}
            value={sheetName}
            data={book.names}
            disabled={saving}
            allowDeselect={false}
            onChange={(value) => value && selectSheet(book, value)}
          />
        )}
        {failed && <Alert color="red">{t("readError")}</Alert>}
        {book && !failed && !sheet.rows.length && <Text>{t("empty")}</Text>}
        {sheet.rows.length > 0 && (
          <>
            {importFields.map((importField) => {
              const error = errors[importField];
              const errorText = t(
                error?.message === "duplicateColumn" ? "duplicateColumn" : "choose",
              );
              return (
                <Controller
                  key={importField}
                  control={control}
                  name={importField}
                  render={({ field }) => (
                    <Select
                      label={t(importField)}
                      data={options}
                      value={field.value}
                      onChange={field.onChange}
                      disabled={saving}
                      clearable={importField === "available"}
                      placeholder={t("choose")}
                      error={error && errorText}
                    />
                  )}
                />
              );
            })}
            {!result.ready && <Text>{t("mapping")}</Text>}
            {result.errors.length > 0 && (
              <Alert color="red">
                {t("invalid", {
                  rows: result.errors.slice(0, SHOWN_ERRORS).join(", "),
                  more: Math.max(0, result.errors.length - SHOWN_ERRORS),
                })}
              </Alert>
            )}
            {result.ready && (
              <Text fw={600}>
                {t("preview", { total: sheet.rows.length, ready: result.items.length })}
              </Text>
            )}
            {result.items.length > 0 && (
              <Table.ScrollContainer minWidth={400}>
                <Table>
                  <Table.Thead>
                    <Table.Tr>
                      {importFields.map((field) => (
                        <Table.Th key={field}>{t(field)}</Table.Th>
                      ))}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {result.items.slice(0, PREVIEW_ROWS).map((item, index) => (
                      <Table.Tr key={index}>
                        <Table.Td>{item.category}</Table.Td>
                        <Table.Td>{item.name}</Table.Td>
                        <Table.Td>{item.price}</Table.Td>
                        <Table.Td>{t(item.available ? "yes" : "no")}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
            <Text size="sm">{t("policy")}</Text>
            {saveError && <Alert color="red">{tErrors(errorKey(saveError))}</Alert>}
            <Button
              type="submit"
              loading={saving}
              disabled={result.ready && (!result.items.length || result.errors.length > 0)}
            >
              {t("submit")}
            </Button>
          </>
        )}
      </Stack>
    </form>
  );
};

const MenuImport = ({ org }: { org: string }) => {
  const t = useTranslations("menu.import");
  const save = useMenuImport(org);
  const [opened, setOpened] = useState(false);
  const [message, setMessage] = useState("");

  const open = () => {
    save.reset();
    setMessage("");
    setOpened(true);
  };
  // Закрытое окно скрыло бы результат и ошибку сохранения.
  const close = () => {
    if (!save.isPending) setOpened(false);
  };
  const submit = (items: ImportRow[]) =>
    save.mutate(items, {
      onSuccess: (added) => {
        setOpened(false);
        setMessage(t("done", { added, skipped: items.length - added }));
      },
    });
  return (
    <>
      <Button variant="light" onClick={open}>
        {t("title")}
      </Button>
      {message && <Text role="status">{message}</Text>}
      <Modal
        opened={opened}
        onClose={close}
        closeButtonProps={{ disabled: save.isPending }}
        title={t("title")}
        size="lg"
      >
        {opened && (
          <ImportForm
            saving={save.isPending}
            saveError={save.error}
            onFileChange={save.reset}
            onSubmit={submit}
          />
        )}
      </Modal>
    </>
  );
};

export default MenuImport;
