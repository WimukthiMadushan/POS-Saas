import { dayRange } from "@/lib/dates";
import { divRound } from "@/lib/money";
import type { Unit } from "@/lib/pos/checkout";
import { db, type Product, type Sale } from "./schema";

export interface Report {
  from: string;
  to: string;
  bills: number;
  grossCents: number;
  refundsCents: number;
  netCents: number;
  costCents: number;
  profitCents: number;
  avgBillCents: number;
  byPayment: { method: string; bills: number; amountCents: number }[];
  daily: { day: string; bills: number; amountCents: number; profitCents: number }[];
  topItems: { key: string; nameEn: string; nameSi: string | null; unit: Unit; qtyMilli: number; revenueCents: number }[];
  lowStock: Pick<Product, "id" | "nameEn" | "nameSi" | "stockMilli" | "lowStockMilli" | "unit">[];
}

function localDay(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

/** Cost of what was sold and kept (refunded quantities excluded). */
export function saleCost(s: Sale): number {
  return s.items.reduce((sum, i) => sum + divRound(i.buyPriceCents * (i.qtyMilli - i.refundedQtyMilli), 1000), 0);
}

/** Pure report builder (unit-tested); `sales` must already be filtered to the range. */
export function summarize(sales: Sale[], products: Product[], from: string, to: string, timeZone: string): Report {
  const grossCents = sales.reduce((s, x) => s + x.totalCents, 0);
  const refundsCents = sales.reduce((s, x) => s + x.refundedCents, 0);
  const netCents = grossCents - refundsCents;
  const costCents = sales.reduce((s, x) => s + saleCost(x), 0);

  const pay = new Map<string, { bills: number; amountCents: number }>();
  const days = new Map<string, { bills: number; amountCents: number; costCents: number }>();
  const items = new Map<string, Report["topItems"][number]>();

  for (const s of sales) {
    const net = s.totalCents - s.refundedCents;
    const p = pay.get(s.paymentMethod) ?? { bills: 0, amountCents: 0 };
    pay.set(s.paymentMethod, { bills: p.bills + 1, amountCents: p.amountCents + net });
    const day = localDay(s.createdAt, timeZone);
    const d = days.get(day) ?? { bills: 0, amountCents: 0, costCents: 0 };
    days.set(day, { bills: d.bills + 1, amountCents: d.amountCents + net, costCents: d.costCents + saleCost(s) });
    for (const i of s.items) {
      const kept = i.qtyMilli - i.refundedQtyMilli;
      if (kept <= 0) continue;
      const key = i.productId ?? `name:${i.nameEn}`;
      const t = items.get(key) ?? { key, nameEn: i.nameEn, nameSi: i.nameSi, unit: i.unit, qtyMilli: 0, revenueCents: 0 };
      t.qtyMilli += kept;
      t.revenueCents += divRound(i.lineTotalCents * kept, i.qtyMilli);
      items.set(key, t);
    }
  }

  return {
    from,
    to,
    bills: sales.length,
    grossCents,
    refundsCents,
    netCents,
    costCents,
    profitCents: netCents - costCents,
    avgBillCents: sales.length ? Math.round(netCents / sales.length) : 0,
    byPayment: [...pay].map(([method, v]) => ({ method, ...v })).sort((a, b) => b.amountCents - a.amountCents),
    daily: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, v]) => ({ day, bills: v.bills, amountCents: v.amountCents, profitCents: v.amountCents - v.costCents })),
    topItems: [...items.values()].sort((a, b) => b.revenueCents - a.revenueCents).slice(0, 10),
    lowStock: products
      .filter((p) => p.isActive === 1 && p.stockMilli <= p.lowStockMilli)
      .sort((a, b) => a.stockMilli - b.stockMilli)
      .slice(0, 20)
      .map(({ id, nameEn, nameSi, stockMilli, lowStockMilli, unit }) => ({ id, nameEn, nameSi, stockMilli, lowStockMilli, unit })),
  };
}

export async function loadSalesInRange(from: string, to: string, timeZone: string): Promise<Sale[]> {
  const { start, end } = dayRange(from, to, timeZone);
  return db.sales.where("createdAt").between(start.getTime(), end.getTime(), true, false).toArray();
}

export async function buildReport(from: string, to: string, timeZone: string): Promise<Report> {
  const [sales, products] = await Promise.all([loadSalesInRange(from, to, timeZone), db.products.toArray()]);
  return summarize(sales, products, from, to, timeZone);
}
