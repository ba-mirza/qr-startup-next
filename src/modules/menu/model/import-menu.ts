import type { WorkSheet } from "xlsx";

export const importFields = ["category", "name", "price", "available"] as const;
export type ImportField = (typeof importFields)[number];
export type Mapping = Record<ImportField, string | null>;
export type ImportRow = { category: string; name: string; price: number; available: boolean };
const aliases: Record<ImportField, string[]> = {
  category: ["категория", "раздел", "category"],
  name: ["название", "блюдо", "название блюда", "наименование", "name", "item"],
  price: ["цена", "цена, ₸", "цена (₸)", "стоимость", "price"],
  available: ["доступно", "доступность", "в наличии", "available", "is_available"],
};

export function guessMapping(headers: string[]): Mapping {
  const find = (field: ImportField) => {
    const index = headers.findIndex((h) => aliases[field].includes(h.trim().toLowerCase()));
    return index < 0 ? null : String(index);
  };
  return {
    category: find("category"),
    name: find("name"),
    price: find("price"),
    available: find("available"),
  };
}

export async function readMenuFile(file: File) {
  if (!/\.(xlsx|xls|ods|csv|tsv)$/i.test(file.name) || file.size > 5 * 1024 * 1024) throw Error();
  const { read, utils } = await import("xlsx");
  const text = /\.(csv|tsv)$/i.test(file.name);
  const book = read(text ? await file.text() : await file.arrayBuffer(), {
    type: text ? "string" : "array",
    raw: true,
    sheetRows: 1002,
    FS: /\.tsv$/i.test(file.name) ? "\t" : undefined,
  });
  function rows(sheet: WorkSheet) {
    const range = utils.decode_range(sheet["!fullref"] ?? sheet["!ref"] ?? "A1");
    if (range.e.r > 1000 || range.e.c >= 100) throw Error();
    return utils
      .sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        raw: true,
        range: 0,
        blankrows: true,
      })
      .map((row) => row.map((value) => String(value ?? "")));
  }
  return { names: book.SheetNames, sheet: (name: string) => rows(book.Sheets[name]) };
}

export function mapMenu(rows: string[][], mapping: Mapping) {
  const items: ImportRow[] = [];
  const errors: number[] = [];
  const seen = new Set<string>();
  const selected = Object.values(mapping).filter((v) => v !== null);
  const ready =
    mapping.category !== null &&
    mapping.name !== null &&
    mapping.price !== null &&
    new Set(selected).size === selected.length;
  if (ready)
    rows.slice(1).forEach((row, index) => {
      if (!row.some((cell) => cell.trim())) return;
      const cell = (field: ImportField) =>
        mapping[field] === null ? "" : (row[Number(mapping[field])] ?? "").trim();
      const name = cell("name");
      const category = cell("category");
      const amount = cell("price")
        .replace(/[\u00a0\u202f ]/g, "")
        .replace(",", ".");
      const price = Number(amount);
      const flag = cell("available").toLowerCase();
      const key = JSON.stringify([category.toLowerCase(), name.toLowerCase()]);
      if (
        !name ||
        name.length > 100 ||
        !category ||
        category.length > 100 ||
        !/^\d+(\.\d{1,2})?$/.test(amount) ||
        price > 9999999999.99 ||
        !["", "да", "нет", "true", "false", "1", "0"].includes(flag) ||
        seen.has(key)
      ) {
        errors.push(index + 2);
        return;
      }
      seen.add(key);
      items.push({ category, name, price, available: !["нет", "false", "0"].includes(flag) });
    });
  return { ready, items, errors };
}
