import { productsToCsv, toCsv } from "@/lib/csv";
import { centsToDecimal, divRound, milliToDecimal } from "@/lib/money";
import { formatDateTime } from "@/lib/receipt";
import { loadSalesInRange } from "./reports";
import { db } from "./schema";

export const TEMPLATE_ROW = {
  sku: "SUG-1", barcode: "4790000000001", nameEn: "Sugar", nameSi: "සීනි", categoryEn: "Groceries", categorySi: "සිල්ලර බඩු",
  unit: "KG", buyPrice: "245", sellPrice: "270", stockQty: "40", lowStockThreshold: "10", isQuickTile: true,
};

export function productTemplateCsv(): string {
  return productsToCsv([TEMPLATE_ROW]);
}

export async function exportProductsCsv(): Promise<string> {
  const [products, categories] = await Promise.all([db.products.where("isActive").equals(1).sortBy("nameEn"), db.categories.toArray()]);
  const cats = new Map(categories.map((c) => [c.id, c]));
  return productsToCsv(
    products.map((p) => {
      const c = p.categoryId ? cats.get(p.categoryId) : undefined;
      return {
        sku: p.sku, barcode: p.barcode, nameEn: p.nameEn, nameSi: p.nameSi, categoryEn: c?.nameEn ?? null, categorySi: c?.nameSi ?? null,
        unit: p.unit, buyPrice: centsToDecimal(p.buyPriceCents), sellPrice: centsToDecimal(p.sellPriceCents),
        stockQty: milliToDecimal(p.stockMilli), lowStockThreshold: milliToDecimal(p.lowStockMilli), isQuickTile: p.isQuickTile,
      };
    }),
  );
}

/** One row per sold item in the range (net of refunds). */
export async function exportSalesCsv(from: string, to: string, timeZone: string): Promise<string> {
  const sales = (await loadSalesInRange(from, to, timeZone)).sort((a, b) => a.createdAt - b.createdAt);
  const rows: unknown[][] = [];
  for (const s of sales) {
    for (const i of s.items) {
      const kept = i.qtyMilli - i.refundedQtyMilli;
      const revenue = divRound(i.lineTotalCents * kept, i.qtyMilli);
      const cost = divRound(i.buyPriceCents * kept, 1000);
      rows.push([
        s.billNumber, formatDateTime(s.createdAt, timeZone), s.paymentMethod, s.status, i.nameEn, i.nameSi ?? "",
        milliToDecimal(i.qtyMilli), milliToDecimal(i.refundedQtyMilli), centsToDecimal(i.unitPriceCents), centsToDecimal(i.lineDiscountCents),
        centsToDecimal(revenue), centsToDecimal(cost), centsToDecimal(revenue - cost),
      ]);
    }
  }
  return toCsv(
    ["bill_no", "date", "payment", "status", "item_en", "item_si", "qty", "refunded_qty", "unit_price", "line_discount", "net_line_revenue", "cost", "profit"],
    rows,
  );
}
