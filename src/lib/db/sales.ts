/**
 * Checkout and refunds. Each runs in a single IndexedDB transaction, so a bill,
 * its stock deductions and its movement records are saved together or not at
 * all (e.g. if the tab is closed mid-way).
 */
import { CheckoutError, computeBill, computeChange, planRefund, stockDemand, type LineInput, type Payment } from "@/lib/pos/checkout";
import { uuid } from "@/lib/utils";
import { db, type Sale, type SaleItem } from "./schema";

export interface CheckoutInput {
  /** Generated when the Pay button is pressed: a double-tap saves the bill only once. */
  saleId: string;
  lines: (LineInput & { nameEn?: string })[];
  billDiscountCents: number;
  paymentMethod: Payment;
  cashReceivedCents: number | null;
  note?: string | null;
}

export interface CheckoutResult {
  sale: Sale;
  duplicate: boolean;
}

export async function checkout(input: CheckoutInput): Promise<CheckoutResult> {
  return db.transaction("rw", [db.shop, db.products, db.sales, db.stockMovements], async () => {
    const existing = await db.sales.get(input.saleId);
    if (existing) return { sale: existing, duplicate: true };

    const shop = await db.shop.get("shop");
    if (!shop) throw new CheckoutError("UNKNOWN_PRODUCT", "Shop is not set up");

    const ids = [...new Set(input.lines.map((l) => l.productId))];
    const products = await db.products.bulkGet(ids);
    const byId = new Map(products.filter((p) => !!p).map((p) => [p!.id, p!]));

    // Units come from the stored product, never from the cart.
    const lines: LineInput[] = input.lines.map((l) => {
      const p = byId.get(l.productId);
      if (!p) throw new CheckoutError("UNKNOWN_PRODUCT", "Product not found", { productId: l.productId });
      return { productId: p.id, unit: p.unit, qtyMilli: l.qtyMilli, unitPriceCents: l.unitPriceCents, lineDiscountCents: l.lineDiscountCents };
    });
    const bill = computeBill(lines, input.billDiscountCents);
    const pay = computeChange(bill.totalCents, input.paymentMethod, input.cashReceivedCents);

    const demand = stockDemand(lines);
    if (!shop.allowNegativeStock) {
      for (const [productId, qty] of demand) {
        const p = byId.get(productId)!;
        if (p.stockMilli < qty) {
          throw new CheckoutError("INSUFFICIENT_STOCK", `Not enough stock for ${p.nameEn}`, { productId, availableMilli: p.stockMilli });
        }
      }
    }

    const now = Date.now();
    const billNumber = shop.billCounter + 1;
    await db.shop.update("shop", { billCounter: billNumber, updatedAt: now });

    const items: SaleItem[] = bill.lines.map((l) => {
      const p = byId.get(l.productId)!;
      return {
        id: uuid(), productId: p.id, nameEn: p.nameEn, nameSi: p.nameSi, unit: p.unit,
        qtyMilli: l.qtyMilli, refundedQtyMilli: 0, unitPriceCents: l.unitPriceCents, buyPriceCents: p.buyPriceCents,
        lineDiscountCents: l.lineDiscountCents, lineTotalCents: l.lineTotalCents,
      };
    });
    const sale: Sale = {
      id: input.saleId, billNumber,
      subtotalCents: bill.subtotalCents, discountCents: bill.discountCents, totalCents: bill.totalCents, refundedCents: 0,
      paymentMethod: input.paymentMethod, cashReceivedCents: pay.cashReceivedCents, changeCents: pay.changeCents,
      status: "COMPLETED", note: input.note ?? null, items, createdAt: now, updatedAt: now,
    };
    await db.sales.add(sale);

    for (const [productId, qty] of demand) {
      const p = byId.get(productId)!;
      const balance = p.stockMilli - qty;
      await db.products.update(productId, { stockMilli: balance, updatedAt: now });
      await db.stockMovements.add({ id: uuid(), productId, deltaMilli: -qty, balanceAfterMilli: balance, reason: "SALE", note: null, saleId: sale.id, createdAt: now });
    }
    return { sale, duplicate: false };
  });
}

/** Refund the whole bill ("ALL") or selected quantities; returned goods go back into stock. */
export async function refundSale(saleId: string, request: { saleItemId: string; qtyMilli: number }[] | "ALL", note: string | null = null): Promise<Sale> {
  return db.transaction("rw", [db.products, db.sales, db.stockMovements], async () => {
    const sale = await db.sales.get(saleId);
    if (!sale) throw new CheckoutError("NOT_FOUND", "Bill not found");
    if (sale.status === "REFUNDED") throw new CheckoutError("INVALID_QTY", "Bill already fully refunded");

    const plan = planRefund({
      items: sale.items.map((i) => ({ id: i.id, productId: i.productId, qtyMilli: i.qtyMilli, refundedQtyMilli: i.refundedQtyMilli, lineTotalCents: i.lineTotalCents })),
      totalCents: sale.totalCents,
      alreadyRefundedCents: sale.refundedCents,
      request,
    });

    const now = Date.now();
    const back = new Map(plan.lines.map((l) => [l.saleItemId, l.qtyMilli]));
    const items = sale.items.map((i) => (back.has(i.id) ? { ...i, refundedQtyMilli: i.refundedQtyMilli + back.get(i.id)! } : i));

    for (const line of plan.lines) {
      if (!line.productId) continue;
      const p = await db.products.get(line.productId);
      if (!p) continue; // product deleted: money is refunded, nothing to restock
      const balance = p.stockMilli + line.qtyMilli;
      await db.products.update(p.id, { stockMilli: balance, updatedAt: now });
      await db.stockMovements.add({ id: uuid(), productId: p.id, deltaMilli: line.qtyMilli, balanceAfterMilli: balance, reason: "REFUND", note, saleId: sale.id, createdAt: now });
    }

    const updated: Sale = {
      ...sale,
      items,
      refundedCents: sale.refundedCents + plan.amountCents,
      status: plan.fullyRefunded ? "REFUNDED" : sale.status,
      note: note ? [sale.note, `Refund: ${note}`].filter(Boolean).join(" | ") : sale.note,
      updatedAt: now,
    };
    await db.sales.put(updated);
    return updated;
  });
}
