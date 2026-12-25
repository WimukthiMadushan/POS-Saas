/**
 * Pure cart state transitions (add / qty / discount / hold / resume).
 * The Zustand store is a thin wrapper so these rules are unit-testable.
 */
import { toMilli } from "@/lib/money";
import { isFractionalUnit, previewBill, type Unit } from "@/lib/pos/checkout";
import type { Product } from "@/lib/db/schema";

export interface CartLine {
  lineId: string;
  productId: string;
  nameEn: string;
  nameSi: string | null;
  unit: Unit;
  unitPriceCents: number;
  qtyMilli: number;
  lineDiscountCents: number;
}

export interface HeldBill {
  id: string;
  label: string;
  heldAt: number;
  lines: CartLine[];
  billDiscountCents: number;
}

export interface CartState {
  lines: CartLine[];
  billDiscountCents: number;
  held: HeldBill[];
}

export const emptyCart: CartState = { lines: [], billDiscountCents: 0, held: [] };
export const MAX_HELD = 20;

let seq = 0;
const nextId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

/**
 * Add a product. Scanning the same piece-unit product again increments its
 * line; weighted items (KG/L) always get the explicit qty passed in.
 */
export function addProduct(state: CartState, p: Pick<Product, "id" | "nameEn" | "nameSi" | "unit" | "sellPriceCents">, qtyMilli?: number): CartState {
  const qty = qtyMilli ?? 1000;
  if (qty <= 0) return state;
  const fractional = isFractionalUnit(p.unit);
  const existing = !fractional ? state.lines.find((l) => l.productId === p.id && l.lineDiscountCents === 0) : undefined;
  if (existing) {
    return {
      ...state,
      lines: state.lines.map((l) => (l.lineId === existing.lineId ? { ...l, qtyMilli: l.qtyMilli + qty } : l)),
    };
  }
  const line: CartLine = {
    lineId: nextId(),
    productId: p.id,
    nameEn: p.nameEn,
    nameSi: p.nameSi,
    unit: p.unit,
    unitPriceCents: p.sellPriceCents,
    qtyMilli: fractional ? qty : Math.max(1000, Math.round(qty / 1000) * 1000),
    lineDiscountCents: 0,
  };
  return { ...state, lines: [...state.lines, line] };
}

export function setQty(state: CartState, lineId: string, qtyMilli: number): CartState {
  if (qtyMilli <= 0) return removeLine(state, lineId);
  return {
    ...state,
    lines: state.lines.map((l) => {
      if (l.lineId !== lineId) return l;
      const q = isFractionalUnit(l.unit) ? qtyMilli : Math.max(1000, Math.round(qtyMilli / 1000) * 1000);
      return { ...l, qtyMilli: q };
    }),
  };
}

/** +/- buttons: 1 unit for piece goods, 0.1 for weighted goods. */
export function stepQty(state: CartState, lineId: string, direction: 1 | -1): CartState {
  const line = state.lines.find((l) => l.lineId === lineId);
  if (!line) return state;
  const step = isFractionalUnit(line.unit) ? 100 : 1000;
  return setQty(state, lineId, line.qtyMilli + direction * step);
}

export function removeLine(state: CartState, lineId: string): CartState {
  return { ...state, lines: state.lines.filter((l) => l.lineId !== lineId) };
}

export function setLinePrice(state: CartState, lineId: string, priceCents: number): CartState {
  if (!Number.isInteger(priceCents) || priceCents < 0) return state;
  return { ...state, lines: state.lines.map((l) => (l.lineId === lineId ? { ...l, unitPriceCents: priceCents } : l)) };
}

export function setLineDiscount(state: CartState, lineId: string, discountCents: number): CartState {
  return {
    ...state,
    lines: state.lines.map((l) => (l.lineId === lineId ? { ...l, lineDiscountCents: Math.max(0, discountCents) } : l)),
  };
}

export function setBillDiscount(state: CartState, discountCents: number): CartState {
  return { ...state, billDiscountCents: Math.max(0, discountCents) };
}

export function clearCart(state: CartState): CartState {
  return { ...state, lines: [], billDiscountCents: 0 };
}

/** Park the current bill and start a fresh one. */
export function holdCurrent(state: CartState, label?: string): CartState {
  if (state.lines.length === 0) return state;
  const held: HeldBill = {
    id: nextId(),
    label: label?.trim() || `#${state.held.length + 1}`,
    heldAt: Date.now(),
    lines: state.lines,
    billDiscountCents: state.billDiscountCents,
  };
  return { lines: [], billDiscountCents: 0, held: [...state.held, held].slice(-MAX_HELD) };
}

/**
 * Bring a held bill back. If the counter already has an open bill, that bill
 * is held in its place so nothing is ever lost.
 */
export function resumeHeld(state: CartState, heldId: string): CartState {
  const target = state.held.find((h) => h.id === heldId);
  if (!target) return state;
  let held = state.held.filter((h) => h.id !== heldId);
  if (state.lines.length > 0) {
    held = [
      ...held,
      { id: nextId(), label: `#${held.length + 1}`, heldAt: Date.now(), lines: state.lines, billDiscountCents: state.billDiscountCents },
    ];
  }
  return { lines: target.lines, billDiscountCents: target.billDiscountCents, held };
}

export function discardHeld(state: CartState, heldId: string): CartState {
  return { ...state, held: state.held.filter((h) => h.id !== heldId) };
}

export function cartTotals(state: Pick<CartState, "lines" | "billDiscountCents">) {
  return previewBill(
    state.lines.map((l) => ({
      productId: l.productId,
      unit: l.unit,
      qtyMilli: l.qtyMilli,
      unitPriceCents: l.unitPriceCents,
      lineDiscountCents: l.lineDiscountCents,
    })),
    state.billDiscountCents,
  );
}

/** Parse a weight/qty typed by the cashier ("0.25", "250g", "1.5kg"). */
export function parseQtyInput(raw: string, unit: Unit): number | null {
  const s = raw.trim().toLowerCase().replace(/,/g, ".");
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(kg|g|l|ml)?$/);
  if (!m) return null;
  let value = m[1];
  const suffix = m[2];
  if ((suffix === "g" && unit === "KG") || (suffix === "ml" && unit === "L")) {
    // 250g -> 0.25 kg
    const n = Number(value) / 1000;
    value = n.toFixed(3);
  }
  try {
    const milli = toMilli(Number(value).toFixed(3));
    if (milli <= 0) return null;
    if (!isFractionalUnit(unit) && milli % 1000 !== 0) return null;
    return milli;
  } catch {
    return null;
  }
}
