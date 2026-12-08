"use client";
import { useState } from "react";
import { Alert, Button, FileInput, Modal, Select, Stack, Table, Text } from "@mantine/core";
import { useTranslations } from "next-intl";
import { errorKey } from "../../api/menu";
import { useMenuImport } from "../../api/menu.queries";
import { guessMapping, importFields, mapMenu, readMenuFile } from "../../model/import-menu";

type Book = Awaited<ReturnType<typeof readMenuFile>>;
function ImportForm({
  org,
  onDone,
}: {
  org: string;
  onDone: (added: number, skipped: number) => void;
}) {
  const t = useTranslations("menu.import");
  const errors = useTranslations("menu.errors");
  const save = useMenuImport(org);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [book, setBook] = useState<Book>();
  const [sheet, setSheet] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState(guessMapping([]));
  function selectSheet(source: Book, name: string) {
    setSheet(name);
    setFailed(false);
    try {
      const values = source.sheet(name);
      setRows(values);
      setMapping(guessMapping(values[0] ?? []));
    } catch {
      setRows([]);
      setFailed(true);
    }
  }
  async function load(file: File | null) {
    setRows([]);
    setBook(undefined);
    setFailed(false);
    save.reset();
    if (!file) return;
    setLoading(true);
    try {
      const source = await readMenuFile(file);
      if (!source.names.length) throw Error();
      setBook(source);
      selectSheet(source, source.names[0]);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  const result = mapMenu(rows, mapping);
  const options = (rows[0] ?? []).map((label, index) => ({
    value: String(index),
    label: label || t("column", { number: index + 1 }),
  }));
  return (
    <Stack>
      <FileInput
        label={t("file")}
        description={t("hint")}
        accept=".xlsx,.xls,.ods,.csv,.tsv"
        disabled={loading || save.isPending}
        onChange={load}
      />
      {book && book.names.length > 1 && (
        <Select
          label={t("sheet")}
          value={sheet}
          data={book.names}
          disabled={save.isPending}
          allowDeselect={false}
          onChange={(value) => value && selectSheet(book, value)}
        />
      )}
      {failed && <Alert color="red">{t("readError")}</Alert>}
      {book && !failed && rows.length < 2 && <Text>{t("empty")}</Text>}
      {rows.length > 1 && (
        <>
          {importFields.map((field) => (
            <Select
              key={field}
              label={t(field)}
              data={options}
              value={mapping[field]}
              disabled={save.isPending}
              clearable={field === "available"}
              placeholder={t("choose")}
              onChange={(value) => setMapping({ ...mapping, [field]: value })}
            />
          ))}
          {!result.ready && <Text>{t("mapping")}</Text>}
          {result.errors.length > 0 && (
            <Alert color="red">
              {t("invalid", { rows: result.errors.slice(0, 10).join(", ") })}
            </Alert>
          )}
          {result.items.length > 0 && (
            <>
              <Text fw={600}>{t("preview", { count: result.items.length })}</Text>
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
                    {result.items.slice(0, 5).map((item, index) => (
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
            </>
          )}
          <Text size="sm">{t("policy")}</Text>
          {save.isError && <Alert color="red">{errors(errorKey(save.error))}</Alert>}
          <Button
            loading={save.isPending}
            disabled={!result.items.length || !!result.errors.length}
            onClick={() =>
              save.mutate(result.items, {
                onSuccess: (added) => onDone(added, result.items.length - added),
              })
            }
          >
            {t("submit")}
          </Button>
        </>
      )}
    </Stack>
  );
}

export default function MenuImport({ org }: { org: string }) {
  const t = useTranslations("menu.import");
  const [opened, setOpened] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <>
      <Button
        variant="light"
        onClick={() => {
          setMessage("");
          setOpened(true);
        }}
      >
        {t("title")}
      </Button>
      {message && <Text role="status">{message}</Text>}
      <Modal opened={opened} onClose={() => setOpened(false)} title={t("title")} size="lg">
        {opened && (
          <ImportForm
            org={org}
            onDone={(added, skipped) => {
              setOpened(false);
              setMessage(t("done", { added, skipped }));
            }}
          />
        )}
      </Modal>
    </>
  );
}
