/**
 * Loads the starter catalog from src/data/ (categories.json, products.json)
 * into the on-device database. Used by the setup wizard and the settings page.
 */
import { STARTER_CATEGORIES, STARTER_PRODUCTS } from "@/data";
import { addCategory } from "@/lib/db/products";
import { db } from "@/lib/db/schema";
import { toCents, toMilli } from "@/lib/money";
import { uuid } from "@/lib/utils";

export { STARTER_CATEGORIES, STARTER_PRODUCTS };

/**
 * Add starter categories/products to the on-device database. Running it
 * again is safe: items the shop already has are skipped.
 */
export async function loadStarterCatalog(): Promise<{ created: number; skipped: number }> {
  return db.transaction("rw", db.categories, db.products, db.stockMovements, async () => {
    const catIds = new Map<string, string>();
    for (const c of STARTER_CATEGORIES) catIds.set(c.key, (await addCategory(c.nameEn, c.nameSi)).id);
    const active = await db.products.where("isActive").equals(1).toArray();
    const names = new Set(active.map((p) => p.nameEn.toLowerCase()));
    const codes = new Set(active.flatMap((p) => [p.barcode, p.sku]).filter(Boolean));
    const now = Date.now();
    // Skip items the shop already has (same English name, barcode or SKU).
    const todo = STARTER_PRODUCTS.filter((it) => !names.has(it.nameEn.toLowerCase()) && !codes.has(it.sku) && !(it.barcode && codes.has(it.barcode)));
    for (const it of todo) {
      const id = uuid();
      const stockMilli = toMilli(it.stock);
      await db.products.add({
        id, categoryId: catIds.get(it.category) ?? null, sku: it.sku, barcode: it.barcode,
        nameEn: it.nameEn, nameSi: it.nameSi, unit: it.unit, buyPriceCents: toCents(it.buyPrice), sellPriceCents: toCents(it.sellPrice),
        stockMilli, lowStockMilli: toMilli(it.lowStock), imageId: null, isQuickTile: it.quickTile, isActive: 1, createdAt: now, updatedAt: now,
      });
      await db.stockMovements.add({ id: uuid(), productId: id, deltaMilli: stockMilli, balanceAfterMilli: stockMilli, reason: "RESTOCK", note: "starter catalog", saleId: null, createdAt: now });
    }
    return { created: todo.length, skipped: STARTER_PRODUCTS.length - todo.length };
  });
}
