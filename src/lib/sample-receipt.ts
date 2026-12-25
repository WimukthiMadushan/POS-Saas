import type { ReceiptSaleInput } from "@/lib/receipt";

/** Demo bill used for the receipt preview in the setup wizard and settings. */
export const SAMPLE_SALE: ReceiptSaleInput = {
  billNumber: 1,
  createdAt: Date.parse("2026-01-15T10:30:00+05:30"),
  paymentMethod: "CASH",
  subtotalCents: 128500,
  discountCents: 3500,
  totalCents: 125000,
  cashReceivedCents: 200000,
  changeCents: 75000,
  items: [
    { nameEn: "Samba Rice", nameSi: "සම්බා සහල්", unit: "KG", qtyMilli: 2000, unitPriceCents: 25000, lineDiscountCents: 0, lineTotalCents: 50000 },
    { nameEn: "Red Dhal (Mysore)", nameSi: "පරිප්පු (මයිසූර්)", unit: "KG", qtyMilli: 500, unitPriceCents: 32000, lineDiscountCents: 0, lineTotalCents: 16000 },
    { nameEn: "Tea Leaves 100g", nameSi: "තේ කොළ 100g", unit: "PKT", qtyMilli: 1000, unitPriceCents: 28000, lineDiscountCents: 0, lineTotalCents: 28000 },
    { nameEn: "Marie Biscuits 80g", nameSi: "මාරි බිස්කට් 80g", unit: "PKT", qtyMilli: 3000, unitPriceCents: 9000, lineDiscountCents: 2000, lineTotalCents: 25000 },
    { nameEn: "Bath Soap", nameSi: "නාන සබන්", unit: "PCS", qtyMilli: 1000, unitPriceCents: 7500, lineDiscountCents: 0, lineTotalCents: 7500 },
  ],
};
