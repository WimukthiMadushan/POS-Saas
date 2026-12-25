import { describe, expect, it } from "vitest";
import { CheckoutError, cashSuggestions, computeBill, computeChange, planRefund, previewBill, stockDemand, type LineInput } from "@/lib/pos/checkout";

const line = (p: Partial<LineInput>): LineInput => ({ productId: "p1", unit: "PCS", qtyMilli: 1000, unitPriceCents: 10000, lineDiscountCents: 0, ...p });

describe("computeBill", () => {
  it("sums lines, line discounts and bill discount", () => {
    const bill = computeBill(
      [
        line({ productId: "rice", unit: "KG", qtyMilli: 2500, unitPriceCents: 25000 }), // 625.00
        line({ productId: "tea", unit: "PKT", qtyMilli: 2000, unitPriceCents: 28000, lineDiscountCents: 2000 }), // 560 - 20
      ],
      1500,
    );
    expect(bill.subtotalCents).toBe(62500 + 56000);
    expect(bill.lineDiscountCents).toBe(2000);
    expect(bill.discountCents).toBe(3500);
    expect(bill.totalCents).toBe(62500 + 56000 - 3500);
    expect(bill.lines[1].lineTotalCents).toBe(54000);
  });

  it("supports fractional kg quantities with exact rounding", () => {
    const bill = computeBill([line({ unit: "KG", qtyMilli: 333, unitPriceCents: 32000 })]);
    expect(bill.totalCents).toBe(10656); // 0.333 x 320.00 = 106.56
  });

  it("rejects fractional quantity for piece units", () => {
    expect(() => computeBill([line({ unit: "PCS", qtyMilli: 1500 })])).toThrow(CheckoutError);
  });

  it("rejects empty cart, zero qty, negative price and excessive discounts", () => {
    expect(() => computeBill([])).toThrow(/empty/i);
    expect(() => computeBill([line({ qtyMilli: 0 })])).toThrow(CheckoutError);
    expect(() => computeBill([line({ unitPriceCents: -1 })])).toThrow(CheckoutError);
    expect(() => computeBill([line({ lineDiscountCents: 10001 })])).toThrow(/exceeds/);
    expect(() => computeBill([line({})], 10001)).toThrow(/exceeds/);
  });

  it("allows a 100% discount (free item) without going negative", () => {
    const bill = computeBill([line({ lineDiscountCents: 10000 })]);
    expect(bill.totalCents).toBe(0);
  });

  it("previewBill clamps instead of throwing", () => {
    const bill = previewBill([line({ lineDiscountCents: 99999 })], 500);
    expect(bill.lines[0].lineDiscountCents).toBe(10000);
    expect(bill.billDiscountCents).toBe(0);
    expect(bill.totalCents).toBe(0);
    expect(previewBill([]).totalCents).toBe(0);
  });
});

describe("computeChange", () => {
  it("computes change for cash", () => {
    expect(computeChange(125000, "CASH", 200000)).toEqual({ cashReceivedCents: 200000, changeCents: 75000 });
  });
  it("defaults to exact cash", () => {
    expect(computeChange(125000, "CASH", null)).toEqual({ cashReceivedCents: 125000, changeCents: 0 });
  });
  it("rejects insufficient cash", () => {
    expect(() => computeChange(125000, "CASH", 100000)).toThrow(/less than/);
  });
  it("ignores cash for card / QR", () => {
    expect(computeChange(125000, "CARD", 999)).toEqual({ cashReceivedCents: null, changeCents: null });
  });
  it("suggests sensible notes", () => {
    const s = cashSuggestions(125000);
    expect(s[0]).toBe(125000);
    expect(s).toContain(130000);
    expect(s).toContain(200000);
    expect(s.every((v) => v >= 125000)).toBe(true);
  });
});

describe("stockDemand", () => {
  it("aggregates the same product across lines", () => {
    const m = stockDemand([
      { productId: "a", qtyMilli: 1000 },
      { productId: "b", qtyMilli: 250 },
      { productId: "a", qtyMilli: 2000 },
    ]);
    expect(m.get("a")).toBe(3000);
    expect(m.get("b")).toBe(250);
  });
});

describe("planRefund (restocking math)", () => {
  const items = [
    { id: "i1", productId: "p1", qtyMilli: 2000, refundedQtyMilli: 0, lineTotalCents: 50000 },
    { id: "i2", productId: "p2", qtyMilli: 1000, refundedQtyMilli: 0, lineTotalCents: 30000 },
  ];

  it("full refund returns every unit and exactly the bill total", () => {
    const plan = planRefund({ items, totalCents: 75000, alreadyRefundedCents: 0, request: "ALL" });
    expect(plan.fullyRefunded).toBe(true);
    expect(plan.amountCents).toBe(75000);
    expect(plan.lines.map((l) => [l.productId, l.qtyMilli])).toEqual([["p1", 2000], ["p2", 1000]]);
  });

  it("partial refund pro-rates the bill discount", () => {
    // bill discount 5000 spread over 80000 of lines: item1 net = 50000*75000/80000 = 46875; 1 of 2 units -> 23438
    const plan = planRefund({ items, totalCents: 75000, alreadyRefundedCents: 0, request: [{ saleItemId: "i1", qtyMilli: 1000 }] });
    expect(plan.fullyRefunded).toBe(false);
    expect(plan.amountCents).toBe(23438);
    expect(plan.lines[0].qtyMilli).toBe(1000);
  });

  it("refunding the remainder later nets the bill to exactly zero", () => {
    const first = planRefund({ items, totalCents: 75000, alreadyRefundedCents: 0, request: [{ saleItemId: "i1", qtyMilli: 1000 }] });
    const after = items.map((i) => (i.id === "i1" ? { ...i, refundedQtyMilli: 1000 } : i));
    const rest = planRefund({ items: after, totalCents: 75000, alreadyRefundedCents: first.amountCents, request: "ALL" });
    expect(rest.fullyRefunded).toBe(true);
    expect(first.amountCents + rest.amountCents).toBe(75000);
  });

  it("refuses to refund more than was sold", () => {
    expect(() => planRefund({ items, totalCents: 75000, alreadyRefundedCents: 0, request: [{ saleItemId: "i2", qtyMilli: 2000 }] })).toThrow(/exceeds/);
    const done = items.map((i) => ({ ...i, refundedQtyMilli: i.qtyMilli }));
    expect(() => planRefund({ items: done, totalCents: 75000, alreadyRefundedCents: 75000, request: "ALL" })).toThrow(/Nothing left/);
  });

  it("rejects unknown items", () => {
    expect(() => planRefund({ items, totalCents: 75000, alreadyRefundedCents: 0, request: [{ saleItemId: "zzz", qtyMilli: 1000 }] })).toThrow(CheckoutError);
  });
});
