import type { CellObject, WorkSheet } from "xlsx";
import { z } from "zod";
import { categorySchema, itemSchema } from "./editor.schema";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_ROWS = 1000;
const MAX_COLUMNS = 100;

export const importFields = ["category", "name", "price", "available"] as const;
export type ImportField = (typeof importFields)[number];

const columnSchema = z.string().nullable();
export const mappingSchema = z
  .object({
    category: columnSchema,
    name: columnSchema,
    price: columnSchema,
    available: columnSchema,
  })
  .superRefine((mapping, context) => {
    importFields.forEach((field, index) => {
      const column = mapping[field];
      if (column === null) {
        if (field !== "available")
          context.addIssue({ code: "custom", path: [field], message: "choose" });
      } else if (importFields.slice(0, index).some((other) => mapping[other] === column)) {
        context.addIssue({ code: "custom", path: [field], message: "duplicateColumn" });
      }
    });
  });
export type Mapping = z.infer<typeof mappingSchema>;

const importRowSchema = z.object({
  category: categorySchema.shape.name,
  name: itemSchema.shape.name,
  price: itemSchema.shape.price,
  available: z.boolean(),
});
export type ImportRow = z.infer<typeof importRowSchema>;

type Cell = string | number | boolean;
type SheetRow = { number: number; cells: Cell[] };
export type MenuSheet = { headers: string[]; rows: SheetRow[] };

const aliases: Record<ImportField, string[]> = {
  category: ["категория", "раздел", "category"],
  name: ["название", "блюдо", "название блюда", "наименование", "name", "item"],
  price: ["цена", "цена, ₸", "цена (₸)", "стоимость", "price"],
  available: ["доступно", "доступность", "в наличии", "available", "is_available"],
};

export const guessMapping = (headers: string[]): Mapping => {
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
};

// Русский Excel сохраняет обычный CSV в windows-1251, а не в UTF-8.
const decodeText = (bytes: ArrayBuffer) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
};

// Только по заголовкам: в строках с блюдами запятые встречаются в названиях и ценах.
const detectSeparator = (text: string) => {
  const counts = { ";": 0, ",": 0, "\t": 0 };
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (char === "\n" || char === "\r") break;
    else if (char === ";" || char === "," || char === "\t") counts[char] += 1;
  }
  if (counts[";"] >= counts[","] && counts[";"] >= counts["\t"]) return ";";
  return counts["\t"] > counts[","] ? "\t" : ",";
};

const cellValue = (cell: CellObject): Cell => {
  if (cell.t === "e") return cell.w ?? "#ERROR";
  return typeof cell.v === "number" || typeof cell.v === "boolean" ? cell.v : String(cell.v ?? "");
};

export const readMenuFile = async (file: File) => {
  if (!/\.(xlsx|xls|ods|csv|tsv)$/i.test(file.name) || file.size > MAX_FILE_SIZE) throw Error();
  const { read, utils } = await import("xlsx");
  const bytes = await file.arrayBuffer();
  const parse = () => {
    if (!/\.(csv|tsv)$/i.test(file.name)) return read(bytes, { type: "array" });
    const text = decodeText(bytes);
    const separator = /\.tsv$/i.test(file.name) ? "\t" : detectSeparator(text);
    return read(text, { type: "string", raw: true, FS: separator });
  };
  const book = parse();

  // Диапазон листа включает пустые отформатированные строки, поэтому считаем только данные.
  const readSheet = (sheet: WorkSheet): MenuSheet => {
    const found = new Map<number, Map<number, Cell>>();
    let width = 0;
    for (const address of Object.keys(sheet)) {
      if (address.startsWith("!")) continue;
      const cell: CellObject = sheet[address];
      const value = cellValue(cell);
      if (!String(value).trim()) continue;
      const { r, c } = utils.decode_cell(address);
      width = Math.max(width, c + 1);
      const row = found.get(r) ?? new Map<number, Cell>();
      row.set(c, value);
      found.set(r, row);
    }
    const dataRows = [...found.keys()].filter((r) => r > 0).sort((a, b) => a - b);
    if (dataRows.length > MAX_ROWS || width > MAX_COLUMNS) throw Error();
    const cells = (r: number) => Array.from({ length: width }, (_, c) => found.get(r)?.get(c) ?? "");
    return {
      headers: cells(0).map(String),
      rows: dataRows.map((r) => ({ number: r + 1, cells: cells(r) })),
    };
  };
  return { names: book.SheetNames, sheet: (name: string) => readSheet(book.Sheets[name]) };
};

const parsePrice = (value: Cell) => {
  if (typeof value === "number") {
    // Формула 1.1*3 хранится как 3.3000000000000003, хотя в таблице видно 3.30.
    const rounded = Math.round(value * 100) / 100;
    return Math.abs(value - rounded) < 1e-6 ? rounded : value;
  }
  const amount = String(value)
    .replace(/\s/g, "")
    .replace(/(₸|тг\.?|тенге)$/i, "")
    .replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(amount) ? Number(amount) : undefined;
};

const parseAvailable = (value: Cell) => {
  const flag = String(value).trim().toLowerCase();
  if (["", "да", "true", "1"].includes(flag)) return true;
  return ["нет", "false", "0"].includes(flag) ? false : undefined;
};

export const mapMenu = (rows: SheetRow[], mapping: Mapping) => {
  const items: ImportRow[] = [];
  const errors: number[] = [];
  const seen = new Set<string>();
  const ready = mappingSchema.safeParse(mapping).success;
  if (!ready) return { ready, items, errors };

  for (const { number, cells } of rows) {
    const cell = (field: ImportField) =>
      mapping[field] === null ? "" : (cells[Number(mapping[field])] ?? "");
    const parsed = importRowSchema.safeParse({
      category: String(cell("category")),
      name: String(cell("name")),
      price: parsePrice(cell("price")),
      available: parseAvailable(cell("available")),
    });
    const key =
      parsed.success &&
      JSON.stringify([parsed.data.category.toLowerCase(), parsed.data.name.toLowerCase()]);
    if (!key || seen.has(key)) {
      errors.push(number);
      continue;
    }
    seen.add(key);
    items.push(parsed.data);
  }
  return { ready, items, errors };
};
