import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/db/schema";
import { addProduct, cartTotals, emptyCart, holdCurrent, parseQtyInput, resumeHeld, setBillDiscount, setQty, stepQty, discardHeld } from "@/lib/pos/cart";

const product = (p: Partial<Product>): Product => ({
  id: "p1",
  categoryId: null,
  sku: null,
  barcode: null,
  nameEn: "Soap",
  nameSi: "සබන්",
  unit: "PCS",
  buyPriceCents: 10000,
  sellPriceCents: 15000,
  stockMilli: 10000,
  lowStockMilli: 2000,
  imageId: null,
  isQuickTile: true,
  isActive: 1,
  createdAt: 0,
  updatedAt: 0,
  ...p,
});

const soap = product({});
const rice = product({ id: "rice", nameEn: "Rice", unit: "KG", sellPriceCents: 25000 });

describe("cart", () => {
  it("scanning the same piece item twice increments its quantity", () => {
    let s = addProduct(emptyCart, soap);
    s = addProduct(s, soap);
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0].qtyMilli).toBe(2000);
  });

  it("weighted items get separate lines with fractional qty", () => {
    let s = addProduct(emptyCart, rice, 500);
    s = addProduct(s, rice, 250);
    expect(s.lines.map((l) => l.qtyMilli)).toEqual([500, 250]);
    expect(cartTotals(s).totalCents).toBe(12500 + 6250);
  });

  it("+/- steps by 1 for pieces and 0.1 for kg; removing at zero", () => {
    let s = addProduct(addProduct(emptyCart, soap), rice, 500);
    const [soapLine, riceLine] = s.lines;
    s = stepQty(s, riceLine.lineId, 1);
    expect(s.lines[1].qtyMilli).toBe(600);
    s = stepQty(s, soapLine.lineId, -1);
    expect(s.lines.map((l) => l.productId)).toEqual(["rice"]);
  });

  it("forces whole numbers for piece units", () => {
    let s = addProduct(emptyCart, soap);
    s = setQty(s, s.lines[0].lineId, 2400);
    expect(s.lines[0].qtyMilli).toBe(2000);
  });

  it("hold parks the bill and starts a fresh one; resume restores it", () => {
    let s = addProduct(emptyCart, soap);
    s = setBillDiscount(s, 1000);
    s = holdCurrent(s, "Nimal");
    expect(s.lines).toHaveLength(0);
    expect(s.billDiscountCents).toBe(0);
    expect(s.held).toHaveLength(1);
    expect(s.held[0].label).toBe("Nimal");

    s = resumeHeld(s, s.held[0].id);
    expect(s.held).toHaveLength(0);
    expect(s.lines[0].productId).toBe("p1");
    expect(s.billDiscountCents).toBe(1000);
  });

  it("resuming while another bill is open holds the open bill (nothing lost)", () => {
    let s = holdCurrent(addProduct(emptyCart, soap), "A");
    s = addProduct(s, rice, 1000);
    s = resumeHeld(s, s.held[0].id);
    expect(s.lines[0].productId).toBe("p1");
    expect(s.held).toHaveLength(1);
    expect(s.held[0].lines[0].productId).toBe("rice");
  });

  it("holding an empty cart is a no-op; discard removes a held bill", () => {
    expect(holdCurrent(emptyCart)).toBe(emptyCart);
    let s = holdCurrent(addProduct(emptyCart, soap));
    s = discardHeld(s, s.held[0].id);
    expect(s.held).toHaveLength(0);
  });

  it("parses cashier weight input", () => {
    expect(parseQtyInput("0.25", "KG")).toBe(250);
    expect(parseQtyInput("250g", "KG")).toBe(250);
    expect(parseQtyInput("1.5kg", "KG")).toBe(1500);
    expect(parseQtyInput("500ml", "L")).toBe(500);
    expect(parseQtyInput("2", "PCS")).toBe(2000);
    expect(parseQtyInput("1.5", "PCS")).toBeNull();
    expect(parseQtyInput("abc", "KG")).toBeNull();
    expect(parseQtyInput("0", "KG")).toBeNull();
  });
});
