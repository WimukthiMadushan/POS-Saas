import { toCents, toMilli } from "@/lib/money";
import { isFractionalUnit, type Unit } from "@/lib/pos/checkout";
import type { ProductImportRow } from "@/lib/csv";
import { uuid } from "@/lib/utils";
import { db, type Category, type Product, type StockReason } from "./schema";

export class ValidationError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export interface ProductInput {
  nameEn: string;
  nameSi?: string | null;
  sku?: string | null;
  barcode?: string | null;
  categoryId?: string | null;
  unit: Unit;
  buyPrice: string;
  sellPrice: string;
  /** Only used when creating; later changes go through adjustStock(). */
  stockQty?: string;
  lowStockThreshold?: string;
  isQuickTile?: boolean;
  imageId?: string | null;
}

const clean = (s: string | null | undefined, max: number) => {
  const v = (s ?? "").trim();
  return v ? v.slice(0, max) : null;
};

function parseMoney(v: string, field: string): number {
  try {
    const c = toCents(v || "0");
    if (c < 0) throw new Error();
    return c;
  } catch {
    throw new ValidationError("Enter a valid price (up to 2 decimals)", field);
  }
}

function parseQty(v: string, field: string, unit: Unit, allowNegative = false): number {
  let m: number;
  try {
    m = toMilli(v || "0");
  } catch {
    throw new ValidationError("Enter a valid quantity (up to 3 decimals)", field);
  }
  if (!allowNegative && m < 0) throw new ValidationError("Cannot be negative", field);
  if (!isFractionalUnit(unit) && m % 1000 !== 0) throw new ValidationError(`Whole numbers only for ${unit}`, field);
  return m;
}

async function assertUnique(field: "barcode" | "sku", value: string | null, exceptId?: string) {
  if (!value) return;
  const clash = await db.products.where(field).equals(value).filter((p) => p.id !== exceptId && p.isActive === 1).first();
  if (clash) throw new ValidationError(`Already used by "${clash.nameEn}"`, field);
}

export async function saveProduct(input: ProductInput, id?: string): Promise<Product> {
  const nameEn = clean(input.nameEn, 120);
  if (!nameEn) throw new ValidationError("Name is required", "nameEn");
  const barcode = clean(input.barcode, 64);
  const sku = clean(input.sku, 64);
  const buyPriceCents = parseMoney(input.buyPrice, "buyPrice");
  const sellPriceCents = parseMoney(input.sellPrice, "sellPrice");
  const lowStockMilli = parseQty(input.lowStockThreshold ?? "0", "lowStockThreshold", "KG");

  return db.transaction("rw", db.products, db.stockMovements, async () => {
    await assertUnique("barcode", barcode, id);
    await assertUnique("sku", sku, id);
    const now = Date.now();
    if (id) {
      const existing = await db.products.get(id);
      if (!existing) throw new ValidationError("Product not found");
      if (!isFractionalUnit(input.unit) && existing.stockMilli % 1000 !== 0) {
        throw new ValidationError(`Current stock is fractional; cannot switch to ${input.unit}`, "unit");
      }
      const updated: Product = {
        ...existing,
        nameEn,
        nameSi: clean(input.nameSi, 120),
        sku,
        barcode,
        categoryId: input.categoryId || null,
        unit: input.unit,
        buyPriceCents,
        sellPriceCents,
        lowStockMilli,
        isQuickTile: !!input.isQuickTile,
        imageId: input.imageId === undefined ? existing.imageId : input.imageId,
        updatedAt: now,
      };
      await db.products.put(updated);
      return updated;
    }
    const stockMilli = parseQty(input.stockQty ?? "0", "stockQty", input.unit, true);
    const product: Product = {
      id: uuid(),
      categoryId: input.categoryId || null,
      sku,
      barcode,
      nameEn,
      nameSi: clean(input.nameSi, 120),
      unit: input.unit,
      buyPriceCents,
      sellPriceCents,
      stockMilli,
      lowStockMilli,
      imageId: input.imageId ?? null,
      isQuickTile: !!input.isQuickTile,
      isActive: 1,
      createdAt: now,
      updatedAt: now,
    };
    await db.products.add(product);
    if (stockMilli !== 0) {
      await db.stockMovements.add({
        id: uuid(), productId: product.id, deltaMilli: stockMilli, balanceAfterMilli: stockMilli,
        reason: "RESTOCK", note: "opening stock", saleId: null, createdAt: now,
      });
    }
    return product;
  });
}

/** Hide a product (kept for bill history). */
export async function deactivateProduct(id: string): Promise<void> {
  await db.products.update(id, { isActive: 0, isQuickTile: false, updatedAt: Date.now() });
}

/** One-tap stock change (+ delivery, − damage/correction). Atomic with its movement record. */
export async function adjustStock(productId: string, deltaMilli: number, reason: Exclude<StockReason, "SALE" | "REFUND">, note: string | null = null) {
  if (!Number.isInteger(deltaMilli) || deltaMilli === 0) throw new ValidationError("Quantity change cannot be zero");
  return db.transaction("rw", db.products, db.stockMovements, async () => {
    const p = await db.products.get(productId);
    if (!p) throw new ValidationError("Product not found");
    const stockMilli = p.stockMilli + deltaMilli;
    const now = Date.now();
    await db.products.update(productId, { stockMilli, updatedAt: now });
    await db.stockMovements.add({ id: uuid(), productId, deltaMilli, balanceAfterMilli: stockMilli, reason, note, saleId: null, createdAt: now });
    return stockMilli;
  });
}

export async function addCategory(nameEn: string, nameSi: string | null = null): Promise<Category> {
  const name = nameEn.trim().slice(0, 80);
  if (!name) throw new ValidationError("Name is required", "nameEn");
  return db.transaction("rw", db.categories, async () => {
    const existing = await db.categories.where("nameEn").equalsIgnoreCase(name).first();
    if (existing) return existing;
    const now = Date.now();
    const c: Category = { id: uuid(), nameEn: name, nameSi: nameSi?.trim() || null, sortOrder: await db.categories.count(), createdAt: now, updatedAt: now };
    await db.categories.add(c);
    return c;
  });
}

/**
 * Apply validated CSV rows in one transaction. Rows match existing products by
 * barcode, then SKU, then English name (updated), otherwise they are created.
 * The CSV stock column is the counted quantity; differences are logged.
 */
export async function importProducts(rows: ProductImportRow[]): Promise<{ created: number; updated: number }> {
  return db.transaction("rw", db.products, db.categories, db.stockMovements, async () => {
    const catIds = new Map<string, string>();
    for (const r of rows) {
      if (r.categoryEn && !catIds.has(r.categoryEn)) catIds.set(r.categoryEn, (await addCategory(r.categoryEn, r.categorySi)).id);
    }
    const all = await db.products.where("isActive").equals(1).toArray();
    const byBarcode = new Map(all.filter((p) => p.barcode).map((p) => [p.barcode!, p]));
    const bySku = new Map(all.filter((p) => p.sku).map((p) => [p.sku!, p]));
    const byName = new Map(all.map((p) => [p.nameEn.toLowerCase(), p]));
    let created = 0;
    let updated = 0;
    const now = Date.now();
    for (const r of rows) {
      const match = (r.barcode && byBarcode.get(r.barcode)) || (r.sku && bySku.get(r.sku)) || byName.get(r.nameEn.toLowerCase());
      const stockMilli = toMilli(r.stockQty);
      const fields = {
        nameEn: r.nameEn, nameSi: r.nameSi, sku: r.sku, barcode: r.barcode, unit: r.unit,
        buyPriceCents: toCents(r.buyPrice), sellPriceCents: toCents(r.sellPrice), lowStockMilli: toMilli(r.lowStockThreshold),
        isQuickTile: r.isQuickTile, categoryId: r.categoryEn ? catIds.get(r.categoryEn) ?? null : null, updatedAt: now,
      };
      if (match) {
        const delta = stockMilli - match.stockMilli;
        await db.products.update(match.id, { ...fields, stockMilli });
        if (delta !== 0) {
          await db.stockMovements.add({ id: uuid(), productId: match.id, deltaMilli: delta, balanceAfterMilli: stockMilli, reason: "ADJUSTMENT", note: "CSV import", saleId: null, createdAt: now });
        }
        updated++;
      } else {
        const id = uuid();
        await db.products.add({ id, ...fields, stockMilli, imageId: null, isActive: 1, createdAt: now });
        if (stockMilli !== 0) {
          await db.stockMovements.add({ id: uuid(), productId: id, deltaMilli: stockMilli, balanceAfterMilli: stockMilli, reason: "RESTOCK", note: "CSV import", saleId: null, createdAt: now });
        }
        created++;
      }
    }
    return { created, updated };
  });
}
