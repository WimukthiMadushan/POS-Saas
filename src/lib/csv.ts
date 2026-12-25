/**
 * Product CSV import / export.
 *
 * Import: header-based (column order does not matter), every row validated
 * independently and errors reported as { row, field, message } so the owner
 * can fix the exact cell. Cells starting with "=" are rejected as spreadsheet
 * formulas; our own export's protective apostrophe is stripped on re-import.
 *
 * Export: every text cell that a spreadsheet could interpret as a formula
 * (= + - @ tab CR) is prefixed with an apostrophe (CSV injection defence).
 */
import Papa from "papaparse";
import { toCents, toMilli } from "@/lib/money";
import type { Unit } from "@/lib/pos/checkout";

export const CSV_COLUMNS = [
  "sku",
  "barcode",
  "name_en",
  "name_si",
  "category_en",
  "category_si",
  "unit",
  "buy_price",
  "sell_price",
  "stock_qty",
  "low_stock_threshold",
  "quick_tile",
] as const;

export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export interface ProductImportRow {
  row: number;
  sku: string | null;
  barcode: string | null;
  nameEn: string;
  nameSi: string | null;
  categoryEn: string | null;
  categorySi: string | null;
  unit: Unit;
  buyPrice: string;
  sellPrice: string;
  stockQty: string;
  lowStockThreshold: string;
  isQuickTile: boolean;
}

export interface CsvRowError {
  row: number;
  field: string;
  message: string;
}

export interface CsvParseResult {
  rows: ProductImportRow[];
  errors: CsvRowError[];
  totalRows: number;
}

const FORMULA_TRIGGERS = ["=", "+", "-", "@", "\t", "\r"];
const UNITS: Unit[] = ["PCS", "KG", "G", "L", "PKT"];
const UNIT_ALIASES: Record<string, Unit> = {
  pcs: "PCS", pc: "PCS", piece: "PCS", pieces: "PCS", nos: "PCS", each: "PCS",
  kg: "KG", kgs: "KG", kilo: "KG",
  g: "G", gram: "G", grams: "G", gm: "G",
  l: "L", ltr: "L", litre: "L", liter: "L",
  pkt: "PKT", packet: "PKT", pack: "PKT",
};

/** Escape a value for CSV export so spreadsheets never execute it. */
export function neutralizeCell(value: unknown): string {
  const s = value == null ? "" : String(value);
  return s.length > 0 && FORMULA_TRIGGERS.includes(s[0]) ? `'${s}` : s;
}

/** Undo our own export escaping: "'=foo" -> "=foo" is then rejected; "'-5" -> "-5". */
function unescapeCell(s: string): string {
  return s.length > 1 && s[0] === "'" && FORMULA_TRIGGERS.includes(s[1]) ? s.slice(1) : s;
}

function normalizeHeader(h: string): string {
  return h.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function textCell(raw: unknown, field: string, row: number, errors: CsvRowError[], max: number): string | null {
  const s = unescapeCell(String(raw ?? "").trim());
  if (!s) return null;
  if (s.startsWith("=")) {
    errors.push({ row, field, message: "Looks like a spreadsheet formula; enter plain text" });
    return null;
  }
  if (s.length > max) {
    errors.push({ row, field, message: `Too long (max ${max} characters)` });
    return null;
  }
  return s;
}

function numberCell(
  raw: unknown,
  field: string,
  row: number,
  errors: CsvRowError[],
  opts: { kind: "money" | "qty"; required?: boolean; allowNegative?: boolean; fallback?: string },
): string | null {
  const s = unescapeCell(String(raw ?? "").trim()).replace(/,/g, "").replace(/^(rs\.?|lkr)\s*/i, "");
  if (!s) {
    if (opts.required) {
      errors.push({ row, field, message: "Required" });
      return null;
    }
    return opts.fallback ?? "0";
  }
  try {
    const n = opts.kind === "money" ? toCents(s) : toMilli(s);
    if (!opts.allowNegative && n < 0) {
      errors.push({ row, field, message: "Cannot be negative" });
      return null;
    }
    return s;
  } catch {
    errors.push({
      row,
      field,
      message: opts.kind === "money" ? "Must be a number with up to 2 decimals" : "Must be a number with up to 3 decimals",
    });
    return null;
  }
}

function boolCell(raw: unknown): boolean {
  return ["1", "true", "yes", "y", "ඔව්"].includes(String(raw ?? "").trim().toLowerCase());
}

export function parseProductCsv(text: string): CsvParseResult {
  const errors: CsvRowError[] = [];
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) {
    return { rows: [], errors: [{ row: 0, field: "file", message: "File is larger than 2 MB" }], totalRows: 0 };
  }
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: normalizeHeader,
  });

  const headers = parsed.meta.fields ?? [];
  if (!headers.includes("name_en")) {
    return { rows: [], errors: [{ row: 1, field: "name_en", message: "Missing required column name_en" }], totalRows: 0 };
  }
  if (!headers.includes("sell_price")) {
    return { rows: [], errors: [{ row: 1, field: "sell_price", message: "Missing required column sell_price" }], totalRows: 0 };
  }
  for (const e of parsed.errors) {
    if (e.type !== "FieldMismatch") errors.push({ row: (e.row ?? 0) + 2, field: "file", message: e.message });
  }
  if (parsed.data.length > MAX_IMPORT_ROWS) {
    return {
      rows: [],
      errors: [{ row: 0, field: "file", message: `Too many rows (max ${MAX_IMPORT_ROWS})` }],
      totalRows: parsed.data.length,
    };
  }

  const rows: ProductImportRow[] = [];
  const seenBarcodes = new Map<string, number>();
  const seenSkus = new Map<string, number>();

  parsed.data.forEach((r, idx) => {
    const row = idx + 2; // header is row 1
    const rowErrors: CsvRowError[] = [];

    const nameEn = textCell(r.name_en, "name_en", row, rowErrors, 120);
    if (!nameEn && !rowErrors.some((e) => e.field === "name_en")) rowErrors.push({ row, field: "name_en", message: "Required" });

    const unitRaw = String(r.unit ?? "").trim();
    let unit: Unit = "PCS";
    if (unitRaw) {
      const u = UNITS.includes(unitRaw.toUpperCase() as Unit) ? (unitRaw.toUpperCase() as Unit) : UNIT_ALIASES[unitRaw.toLowerCase()];
      if (u) unit = u;
      else rowErrors.push({ row, field: "unit", message: `Unknown unit "${unitRaw}" (use PCS, KG, G, L or PKT)` });
    }

    const barcode = textCell(r.barcode, "barcode", row, rowErrors, 64);
    const sku = textCell(r.sku, "sku", row, rowErrors, 64);
    if (barcode) {
      if (seenBarcodes.has(barcode)) {
        rowErrors.push({ row, field: "barcode", message: `Duplicate barcode (also on row ${seenBarcodes.get(barcode)})` });
      } else seenBarcodes.set(barcode, row);
    }
    if (sku) {
      if (seenSkus.has(sku)) rowErrors.push({ row, field: "sku", message: `Duplicate SKU (also on row ${seenSkus.get(sku)})` });
      else seenSkus.set(sku, row);
    }

    const sellPrice = numberCell(r.sell_price, "sell_price", row, rowErrors, { kind: "money", required: true });
    const buyPrice = numberCell(r.buy_price, "buy_price", row, rowErrors, { kind: "money" });
    const stockQty = numberCell(r.stock_qty, "stock_qty", row, rowErrors, { kind: "qty", allowNegative: true });
    const low = numberCell(r.low_stock_threshold, "low_stock_threshold", row, rowErrors, { kind: "qty" });

    if (stockQty && unit !== "KG" && unit !== "L" && toMilli(stockQty) % 1000 !== 0) {
      rowErrors.push({ row, field: "stock_qty", message: `Whole numbers only for unit ${unit}` });
    }

    const nameSi = textCell(r.name_si, "name_si", row, rowErrors, 120);
    const categoryEn = textCell(r.category_en, "category_en", row, rowErrors, 80);
    const categorySi = textCell(r.category_si, "category_si", row, rowErrors, 80);

    if (rowErrors.length) {
      errors.push(...rowErrors);
      return;
    }
    rows.push({
      row,
      sku,
      barcode,
      nameEn: nameEn!,
      nameSi,
      categoryEn,
      categorySi,
      unit,
      buyPrice: buyPrice ?? "0",
      sellPrice: sellPrice!,
      stockQty: stockQty ?? "0",
      lowStockThreshold: low ?? "0",
      isQuickTile: boolCell(r.quick_tile),
    });
  });

  return { rows, errors, totalRows: parsed.data.length };
}

export interface ProductExportRow {
  sku: string | null;
  barcode: string | null;
  nameEn: string;
  nameSi: string | null;
  categoryEn: string | null;
  categorySi: string | null;
  unit: string;
  buyPrice: string;
  sellPrice: string;
  stockQty: string;
  lowStockThreshold: string;
  isQuickTile: boolean;
}

export function toCsv(headers: readonly string[], rows: unknown[][]): string {
  const body = Papa.unparse(
    { fields: [...headers], data: rows.map((r) => r.map(neutralizeCell)) },
    { quotes: false, newline: "\r\n" },
  );
  // BOM so Excel opens UTF-8 Sinhala correctly.
  return "\uFEFF" + body + "\r\n";
}

export function productsToCsv(rows: ProductExportRow[]): string {
  return toCsv(
    CSV_COLUMNS,
    rows.map((p) => [
      p.sku,
      p.barcode,
      p.nameEn,
      p.nameSi,
      p.categoryEn,
      p.categorySi,
      p.unit,
      p.buyPrice,
      p.sellPrice,
      p.stockQty,
      p.lowStockThreshold,
      p.isQuickTile ? "yes" : "no",
    ]),
  );
}
