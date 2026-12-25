/**
 * Pure checkout math shared by the POS screen (client) and the sale service
 * (server). All money is integer cents, all quantities integer milli-units.
 *
 *   gross        = round(unitPrice x qty)
 *   lineTotal    = gross - lineDiscount
 *   subtotal     = sum(gross)
 *   discount     = sum(lineDiscount) + billDiscount
 *   total        = subtotal - discount  (= sum(lineTotal) - billDiscount)
 */
import { divRound, lineGross } from "@/lib/money";

export type Unit = "PCS" | "KG" | "G" | "L" | "PKT";
export type Payment = "CASH" | "CARD" | "QR";

export const FRACTIONAL_UNITS: ReadonlySet<Unit> = new Set(["KG", "L"]);

export function isFractionalUnit(unit: Unit): boolean {
  return FRACTIONAL_UNITS.has(unit);
}

export class CheckoutError extends Error {
  constructor(
    public code:
      | "EMPTY_CART"
      | "INVALID_QTY"
      | "INVALID_PRICE"
      | "INVALID_DISCOUNT"
      | "INSUFFICIENT_CASH"
      | "UNKNOWN_PRODUCT"
      | "NOT_FOUND"
      | "INSUFFICIENT_STOCK",
    message: string,
    public meta?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "CheckoutError";
  }
}

export interface LineInput {
  productId: string;
  unit: Unit;
  qtyMilli: number;
  unitPriceCents: number;
  lineDiscountCents: number;
}

export interface LineResult extends LineInput {
  grossCents: number;
  lineTotalCents: number;
}

export interface BillResult {
  lines: LineResult[];
  subtotalCents: number;
  lineDiscountCents: number;
  billDiscountCents: number;
  discountCents: number;
  totalCents: number;
}

export const MAX_QTY_MILLI = 1_000_000_000; // 1,000,000 units
export const MAX_PRICE_CENTS = 100_000_000_00; // LKR 100M

export function validateLine(line: LineInput): void {
  if (!Number.isInteger(line.qtyMilli) || line.qtyMilli <= 0 || line.qtyMilli > MAX_QTY_MILLI) {
    throw new CheckoutError("INVALID_QTY", "Quantity must be greater than zero", { productId: line.productId });
  }
  if (!isFractionalUnit(line.unit) && line.qtyMilli % 1000 !== 0) {
    throw new CheckoutError("INVALID_QTY", `Quantity for unit ${line.unit} must be a whole number`, {
      productId: line.productId,
    });
  }
  if (!Number.isInteger(line.unitPriceCents) || line.unitPriceCents < 0 || line.unitPriceCents > MAX_PRICE_CENTS) {
    throw new CheckoutError("INVALID_PRICE", "Invalid unit price", { productId: line.productId });
  }
  if (!Number.isInteger(line.lineDiscountCents) || line.lineDiscountCents < 0) {
    throw new CheckoutError("INVALID_DISCOUNT", "Invalid line discount", { productId: line.productId });
  }
  if (line.lineDiscountCents > lineGross(line.unitPriceCents, line.qtyMilli)) {
    throw new CheckoutError("INVALID_DISCOUNT", "Line discount exceeds line amount", { productId: line.productId });
  }
}

export function computeLine(line: LineInput): LineResult {
  const grossCents = lineGross(line.unitPriceCents, line.qtyMilli);
  return { ...line, grossCents, lineTotalCents: grossCents - line.lineDiscountCents };
}

/** Strict computation: throws CheckoutError on any invalid input (used server-side). */
export function computeBill(lines: LineInput[], billDiscountCents = 0): BillResult {
  if (lines.length === 0) throw new CheckoutError("EMPTY_CART", "Cart is empty");
  lines.forEach(validateLine);
  const computed = lines.map(computeLine);
  const subtotalCents = computed.reduce((s, l) => s + l.grossCents, 0);
  const lineDiscountCents = computed.reduce((s, l) => s + l.lineDiscountCents, 0);
  const afterLines = subtotalCents - lineDiscountCents;
  if (!Number.isInteger(billDiscountCents) || billDiscountCents < 0 || billDiscountCents > afterLines) {
    throw new CheckoutError("INVALID_DISCOUNT", "Bill discount exceeds bill amount");
  }
  const discountCents = lineDiscountCents + billDiscountCents;
  return {
    lines: computed,
    subtotalCents,
    lineDiscountCents,
    billDiscountCents,
    discountCents,
    totalCents: subtotalCents - discountCents,
  };
}

/**
 * Lenient computation for the live cart UI: clamps discounts instead of
 * throwing, and tolerates an empty cart.
 */
export function previewBill(lines: LineInput[], billDiscountCents = 0): BillResult {
  const computed = lines.map((l) => {
    const gross = lineGross(Math.max(0, l.unitPriceCents), Math.max(0, l.qtyMilli));
    const disc = Math.min(Math.max(0, l.lineDiscountCents), gross);
    return { ...l, lineDiscountCents: disc, grossCents: gross, lineTotalCents: gross - disc };
  });
  const subtotalCents = computed.reduce((s, l) => s + l.grossCents, 0);
  const lineDiscountCents = computed.reduce((s, l) => s + l.lineDiscountCents, 0);
  const bill = Math.min(Math.max(0, billDiscountCents), subtotalCents - lineDiscountCents);
  return {
    lines: computed,
    subtotalCents,
    lineDiscountCents,
    billDiscountCents: bill,
    discountCents: lineDiscountCents + bill,
    totalCents: subtotalCents - lineDiscountCents - bill,
  };
}

export function computeChange(
  totalCents: number,
  payment: Payment,
  cashReceivedCents?: number | null,
): { cashReceivedCents: number | null; changeCents: number | null } {
  if (payment !== "CASH") return { cashReceivedCents: null, changeCents: null };
  const received = cashReceivedCents ?? totalCents;
  if (!Number.isInteger(received) || received < totalCents) {
    throw new CheckoutError("INSUFFICIENT_CASH", "Cash received is less than the total");
  }
  return { cashReceivedCents: received, changeCents: received - totalCents };
}

/** Aggregate requested quantity per product (a product may appear on several lines). */
export function stockDemand(lines: Pick<LineInput, "productId" | "qtyMilli">[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lines) m.set(l.productId, (m.get(l.productId) ?? 0) + l.qtyMilli);
  return m;
}

/** Quick-cash suggestions for the payment dialog (exact, then common LKR notes). */
export function cashSuggestions(totalCents: number): number[] {
  const notes = [100, 500, 1000, 2000, 5000].map((n) => n * 100);
  const out = new Set<number>([totalCents]);
  for (const n of notes) {
    if (n >= totalCents) out.add(n);
    const roundedUp = Math.ceil(totalCents / n) * n;
    if (roundedUp > totalCents) out.add(roundedUp);
  }
  return [...out].sort((a, b) => a - b).slice(0, 5);
}

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

export interface RefundableItem {
  id: string;
  productId: string | null;
  qtyMilli: number;
  refundedQtyMilli: number;
  lineTotalCents: number;
}

export interface RefundPlanLine {
  saleItemId: string;
  productId: string | null;
  qtyMilli: number;
  amountCents: number;
}

export interface RefundPlan {
  lines: RefundPlanLine[];
  amountCents: number;
  fullyRefunded: boolean;
}

/**
 * Work out what a refund returns to stock and how much money goes back.
 * The bill-level discount is shared pro-rata across lines so refunding every
 * item always returns exactly `totalAmount - refundedAmount`.
 */
export function planRefund(args: {
  items: RefundableItem[];
  totalCents: number;
  alreadyRefundedCents: number;
  request: { saleItemId: string; qtyMilli: number }[] | "ALL";
}): RefundPlan {
  const { items, totalCents, alreadyRefundedCents } = args;
  const byId = new Map(items.map((i) => [i.id, i]));
  const requested =
    args.request === "ALL"
      ? items
          .map((i) => ({ saleItemId: i.id, qtyMilli: i.qtyMilli - i.refundedQtyMilli }))
          .filter((r) => r.qtyMilli > 0)
      : args.request;

  if (requested.length === 0) throw new CheckoutError("INVALID_QTY", "Nothing left to refund");

  const merged = new Map<string, number>();
  for (const r of requested) {
    if (!byId.has(r.saleItemId)) throw new CheckoutError("UNKNOWN_PRODUCT", "Item is not on this bill");
    if (!Number.isInteger(r.qtyMilli) || r.qtyMilli <= 0) throw new CheckoutError("INVALID_QTY", "Invalid refund quantity");
    merged.set(r.saleItemId, (merged.get(r.saleItemId) ?? 0) + r.qtyMilli);
  }

  const sumLineTotals = items.reduce((s, i) => s + i.lineTotalCents, 0);
  const lines: RefundPlanLine[] = [];
  for (const [id, qty] of merged) {
    const item = byId.get(id)!;
    const remaining = item.qtyMilli - item.refundedQtyMilli;
    if (qty > remaining) {
      throw new CheckoutError("INVALID_QTY", "Refund quantity exceeds quantity sold", { saleItemId: id });
    }
    // Item's share of the net bill total, then its share by quantity.
    const itemNet = sumLineTotals === 0 ? 0 : divRound(item.lineTotalCents * totalCents, sumLineTotals);
    lines.push({ saleItemId: id, productId: item.productId, qtyMilli: qty, amountCents: divRound(itemNet * qty, item.qtyMilli) });
  }

  const fullyRefunded = items.every(
    (i) => i.qtyMilli - i.refundedQtyMilli - (merged.get(i.id) ?? 0) === 0,
  );
  let amountCents = lines.reduce((s, l) => s + l.amountCents, 0);
  const maxRefundable = totalCents - alreadyRefundedCents;
  if (fullyRefunded) {
    // Absorb rounding so the bill nets to exactly zero.
    const diff = maxRefundable - amountCents;
    if (lines.length > 0) lines[lines.length - 1].amountCents += diff;
    amountCents = maxRefundable;
  } else {
    amountCents = Math.min(amountCents, maxRefundable);
  }
  return { lines, amountCents, fullyRefunded };
}
