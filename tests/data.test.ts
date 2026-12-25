import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { SHOP_DEFAULTS, STARTER_CATEGORIES, STARTER_PRODUCTS } from "@/data";
import { adjustStock, deactivateProduct, saveProduct, ValidationError } from "@/lib/db/products";
import { ALL_TABLES, db } from "@/lib/db/schema";
import { ensureShop } from "@/lib/db/settings";
import { toCents } from "@/lib/money";
import { loadStarterCatalog } from "@/lib/starter-catalog";

describe("src/data files", () => {
  it("has 100 starter products, each in a known category", () => {
    expect(STARTER_PRODUCTS).toHaveLength(100);
    const keys = new Set(STARTER_CATEGORIES.map((c) => c.key));
    expect(STARTER_PRODUCTS.filter((p) => !keys.has(p.category))).toEqual([]);
    // every category is used
    expect(new Set(STARTER_PRODUCTS.map((p) => p.category)).size).toBe(keys.size);
  });

  it("has no duplicate names, SKUs or barcodes", () => {
    const dupes = (xs: (string | null)[]) => xs.filter((x, i) => x !== null && xs.indexOf(x) !== i);
    expect(dupes(STARTER_PRODUCTS.map((p) => p.nameEn.toLowerCase()))).toEqual([]);
    expect(dupes(STARTER_PRODUCTS.map((p) => p.sku))).toEqual([]);
    expect(dupes(STARTER_PRODUCTS.map((p) => p.barcode))).toEqual([]);
  });

  it("never sells below cost, and piece items have whole-number stock", () => {
    expect(STARTER_PRODUCTS.filter((p) => toCents(p.sellPrice) < toCents(p.buyPrice))).toEqual([]);
    expect(STARTER_PRODUCTS.filter((p) => !["KG", "L"].includes(p.unit) && p.stock.includes("."))).toEqual([]);
  });

  it("shop defaults are Sri Lankan", () => {
    expect(SHOP_DEFAULTS).toMatchObject({ currency: "LKR", timezone: "Asia/Colombo" });
  });
});

describe("products on the device", () => {
  beforeEach(async () => {
    await Promise.all(ALL_TABLES.map((t) => db.table(t).clear()));
    await ensureShop();
  });

  it("loads all 100 starter products once, even if run twice", async () => {
    expect(await loadStarterCatalog()).toEqual({ created: 100, skipped: 0 });
    expect(await loadStarterCatalog()).toEqual({ created: 0, skipped: 100 });
    expect(await db.products.count()).toBe(100);
    expect(await db.categories.count()).toBe(STARTER_CATEGORIES.length);
    const soap = await db.products.where("sku").equals("CAR-001").first();
    expect(soap).toMatchObject({ nameSi: "නාන සබන්", sellPriceCents: 16500, stockMilli: 40000 });
  });

  it("adds, edits, restocks and removes a product", async () => {
    const p = await saveProduct({ nameEn: "Ginger Beer", nameSi: "ජින්ජර් බියර්", unit: "PCS", buyPrice: "120", sellPrice: "150", stockQty: "12", barcode: "2000000000008" });
    expect(p).toMatchObject({ sellPriceCents: 15000, stockMilli: 12000, isActive: 1 });

    const edited = await saveProduct({ nameEn: "Ginger Beer 400ml", unit: "PCS", buyPrice: "120", sellPrice: "160", barcode: "2000000000008" }, p.id);
    expect(edited).toMatchObject({ nameEn: "Ginger Beer 400ml", sellPriceCents: 16000, stockMilli: 12000 });

    await adjustStock(p.id, 6000, "RESTOCK", "delivery");
    expect((await db.products.get(p.id))!.stockMilli).toBe(18000);

    await deactivateProduct(p.id);
    expect((await db.products.get(p.id))!.isActive).toBe(0);
    // A removed product's barcode can be reused by a new product.
    await expect(saveProduct({ nameEn: "Other", unit: "PCS", buyPrice: "1", sellPrice: "2", barcode: "2000000000008" })).resolves.toBeTruthy();
  });

  it("rejects duplicate barcodes and fractional piece quantities", async () => {
    await saveProduct({ nameEn: "A", unit: "PCS", buyPrice: "1", sellPrice: "2", barcode: "2000000000015" });
    await expect(saveProduct({ nameEn: "B", unit: "PCS", buyPrice: "1", sellPrice: "2", barcode: "2000000000015" })).rejects.toBeInstanceOf(ValidationError);
    await expect(saveProduct({ nameEn: "C", unit: "PCS", buyPrice: "1", sellPrice: "2", stockQty: "1.5" })).rejects.toBeInstanceOf(ValidationError);
  });
});
