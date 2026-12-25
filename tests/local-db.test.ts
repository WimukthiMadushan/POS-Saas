import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { BackupError, backupDue, createBackup, exportBackupJson, restoreBackup } from "@/lib/db/backup";
import { saveProduct } from "@/lib/db/products";
import { summarize } from "@/lib/db/reports";
import { checkout, refundSale } from "@/lib/db/sales";
import { ALL_TABLES, db, type Product } from "@/lib/db/schema";
import { ensureShop, updateShop } from "@/lib/db/settings";
import { CheckoutError } from "@/lib/pos/checkout";

let soap: Product;
let rice: Product;

beforeEach(async () => {
  await Promise.all(ALL_TABLES.map((t) => db.table(t).clear()));
  await ensureShop();
  soap = await saveProduct({ nameEn: "Soap", nameSi: "සබන්", unit: "PCS", buyPrice: "100", sellPrice: "150", stockQty: "10" });
  rice = await saveProduct({ nameEn: "Rice", unit: "KG", buyPrice: "200", sellPrice: "250", stockQty: "5" });
});

const stock = async (id: string) => (await db.products.get(id))!.stockMilli;

function sellSoapAndRice(saleId = "s1") {
  return checkout({
    saleId,
    lines: [
      { productId: soap.id, unit: "PCS", qtyMilli: 2000, unitPriceCents: 15000, lineDiscountCents: 1000 },
      { productId: rice.id, unit: "KG", qtyMilli: 1500, unitPriceCents: 25000, lineDiscountCents: 0 },
    ],
    billDiscountCents: 2500,
    paymentMethod: "CASH",
    cashReceivedCents: 100000,
  });
}

describe("checkout (on-device)", () => {
  it("saves the bill, totals, change and deducts stock", async () => {
    const { sale, duplicate } = await sellSoapAndRice();
    expect(duplicate).toBe(false);
    // 2 x 150 + 1.5 kg x 250 = 675; discounts 10 (item) + 25 (bill) -> 640
    expect(sale.subtotalCents).toBe(67500);
    expect(sale.discountCents).toBe(3500);
    expect(sale.totalCents).toBe(64000);
    expect(sale.changeCents).toBe(36000);
    expect(sale.billNumber).toBe(1);
    expect(await stock(soap.id)).toBe(8000);
    expect(await stock(rice.id)).toBe(3500);
    const moves = await db.stockMovements.where("saleId").equals(sale.id).toArray();
    expect(moves.map((m) => m.deltaMilli).sort()).toEqual([-1500, -2000]);
  });

  it("numbers bills in order", async () => {
    await sellSoapAndRice("a");
    const { sale } = await sellSoapAndRice("b");
    expect(sale.billNumber).toBe(2);
  });

  it("a double-tapped Pay saves the bill only once", async () => {
    await sellSoapAndRice("same");
    const again = await sellSoapAndRice("same");
    expect(again.duplicate).toBe(true);
    expect(await db.sales.count()).toBe(1);
    expect(await stock(soap.id)).toBe(8000);
  });

  it("rejects selling more than stock and changes nothing", async () => {
    const attempt = checkout({
      saleId: "x",
      lines: [{ productId: soap.id, unit: "PCS", qtyMilli: 11000, unitPriceCents: 15000, lineDiscountCents: 0 }],
      billDiscountCents: 0,
      paymentMethod: "CARD",
      cashReceivedCents: null,
    });
    await expect(attempt).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
    expect(await db.sales.count()).toBe(0);
    expect(await stock(soap.id)).toBe(10000);
    expect((await db.shop.get("shop"))!.billCounter).toBe(0);
  });

  it("allows negative stock when the shop allows it", async () => {
    await updateShop({ allowNegativeStock: true });
    await checkout({
      saleId: "neg",
      lines: [{ productId: soap.id, unit: "PCS", qtyMilli: 12000, unitPriceCents: 15000, lineDiscountCents: 0 }],
      billDiscountCents: 0,
      paymentMethod: "QR",
      cashReceivedCents: null,
    });
    expect(await stock(soap.id)).toBe(-2000);
  });

  it("rejects cash below the total", async () => {
    const attempt = checkout({
      saleId: "low",
      lines: [{ productId: soap.id, unit: "PCS", qtyMilli: 1000, unitPriceCents: 15000, lineDiscountCents: 0 }],
      billDiscountCents: 0,
      paymentMethod: "CASH",
      cashReceivedCents: 10000,
    });
    await expect(attempt).rejects.toBeInstanceOf(CheckoutError);
  });
});

describe("refunds (on-device)", () => {
  it("full refund restocks everything and marks the bill refunded", async () => {
    const { sale } = await sellSoapAndRice();
    const r = await refundSale(sale.id, "ALL");
    expect(r.status).toBe("REFUNDED");
    expect(r.refundedCents).toBe(sale.totalCents);
    expect(await stock(soap.id)).toBe(10000);
    expect(await stock(rice.id)).toBe(5000);
  });

  it("partial refunds add up to the bill total and cannot exceed it", async () => {
    const { sale } = await sellSoapAndRice();
    const soapLine = sale.items.find((i) => i.productId === soap.id)!;
    const first = await refundSale(sale.id, [{ saleItemId: soapLine.id, qtyMilli: 1000 }]);
    expect(first.status).toBe("COMPLETED");
    expect(first.refundedCents).toBeGreaterThan(0);
    expect(await stock(soap.id)).toBe(9000);

    const rest = await refundSale(sale.id, "ALL");
    expect(rest.refundedCents).toBe(sale.totalCents);
    expect(rest.status).toBe("REFUNDED");
    await expect(refundSale(sale.id, [{ saleItemId: soapLine.id, qtyMilli: 1000 }])).rejects.toBeInstanceOf(CheckoutError);
    expect(await stock(soap.id)).toBe(10000);
  });

  it("refunded bills net to zero in reports", async () => {
    const { sale } = await sellSoapAndRice();
    await refundSale(sale.id, "ALL");
    const sales = await db.sales.toArray();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
    const rep = summarize(sales, await db.products.toArray(), today, today, "Asia/Colombo");
    expect(rep.netCents).toBe(0);
    expect(rep.profitCents).toBe(0);
  });
});

describe("backup & restore", () => {
  it("round-trips all data including images", async () => {
    const imageId = "img1";
    await db.images.add({ id: imageId, type: "image/png", data: new Uint8Array([1, 2, 3, 250]).buffer, createdAt: 1 });
    await updateShop({ name: "Saman Stores", logoImageId: imageId });
    await sellSoapAndRice();
    const { json, fileName } = await exportBackupJson();
    expect(fileName).toMatch(/^kade-pos-backup-saman-stores-\d{4}-\d{2}-\d{2}\.json$/);
    expect((await db.shop.get("shop"))!.lastBackupAt).not.toBeNull();

    await Promise.all(ALL_TABLES.map((t) => db.table(t).clear()));
    const r = await restoreBackup(json);
    expect(r).toEqual({ products: 2, sales: 1 });
    expect((await db.shop.get("shop"))!.name).toBe("Saman Stores");
    expect(await stock(soap.id)).toBe(8000);
    const img = await db.images.get(imageId);
    expect([...new Uint8Array(img!.data)]).toEqual([1, 2, 3, 250]);

    // Bill numbers continue after a restore.
    const { sale } = await sellSoapAndRice("after");
    expect(sale.billNumber).toBe(2);
  });

  it("restore replaces data that was on the device", async () => {
    const json = JSON.stringify(await createBackup());
    await saveProduct({ nameEn: "Extra", unit: "PCS", buyPrice: "1", sellPrice: "2" });
    await restoreBackup(json);
    expect(await db.products.count()).toBe(2);
  });

  it("billCounter is never behind the highest bill number", async () => {
    await sellSoapAndRice();
    const b = await createBackup();
    b.shop.billCounter = 0;
    await restoreBackup(JSON.stringify(b));
    expect((await db.shop.get("shop"))!.billCounter).toBe(1);
  });

  it("rejects other files and damaged backups without touching data", async () => {
    await expect(restoreBackup("not json")).rejects.toBeInstanceOf(BackupError);
    await expect(restoreBackup(JSON.stringify({ app: "other" }))).rejects.toThrow(/not a Kade POS backup/);
    const b = await createBackup();
    (b.products[0] as { sellPriceCents: unknown }).sellPriceCents = "abc";
    await expect(restoreBackup(JSON.stringify(b))).rejects.toThrow(/damaged/);
    expect(await db.products.count()).toBe(2);
  });

  it("reminds after 7 days without a backup", () => {
    const day = 864e5;
    const setup = 1_700_000_000_000;
    expect(backupDue({ onboardedAt: null, lastBackupAt: null }, setup + 100 * day)).toBe(false);
    expect(backupDue({ onboardedAt: setup, lastBackupAt: null }, setup + 6 * day)).toBe(false);
    expect(backupDue({ onboardedAt: setup, lastBackupAt: null }, setup + 7 * day)).toBe(true);
    expect(backupDue({ onboardedAt: setup, lastBackupAt: setup + 5 * day }, setup + 10 * day)).toBe(false);
  });
});
