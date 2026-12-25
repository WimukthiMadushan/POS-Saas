import { describe, expect, it } from "vitest";
import { buildReceipt, receiptToText } from "@/lib/receipt";
import { SAMPLE_SALE } from "@/lib/sample-receipt";

const shop = {
  name: "Saman Stores",
  address: "Kandy",
  phone: "0771234567",
  logoUrl: null,
  footerEn: "Thank you!",
  footerSi: "ස්තූතියි!",
  receiptLang: "both" as const,
  paperWidth: "58mm" as const,
  timezone: "Asia/Colombo",
};

describe("buildReceipt", () => {
  it("bilingual receipt shows both names and both footers", () => {
    const r = buildReceipt(shop, SAMPLE_SALE);
    expect(r.lines[0]).toMatchObject({ name: "Samba Rice", nameAlt: "සම්බා සහල්", total: "500.00" });
    expect(r.footer).toEqual(["Thank you!", "ස්තූතියි!"]);
    expect(r.totals.find((t) => t.strong)?.label).toBe("Total / එකතුව");
    expect(r.billLabel).toContain("#000001");
    expect(r.date).toBe("15/01/2026, 10:30");
  });

  it("Sinhala-only receipt uses Sinhala names, units and labels", () => {
    const r = buildReceipt(shop, SAMPLE_SALE, { lang: "si" });
    expect(r.lines[0].name).toBe("සම්බා සහල්");
    expect(r.lines[0].unit).toBe("කි.ග්‍රෑ.");
    expect(r.footer).toEqual(["ස්තූතියි!"]);
    expect(r.totals.map((t) => t.label)).toContain("ඉතිරි මුදල");
  });

  it("English receipt, discounts and change", () => {
    const r = buildReceipt(shop, SAMPLE_SALE, { lang: "en" });
    expect(r.totals.map((t) => [t.label, t.value])).toEqual([
      ["Subtotal", "1,285.00"],
      ["Discount", "-35.00"],
      ["Total", "1,250.00"],
      ["Paid", "Cash"],
      ["Cash", "2,000.00"],
      ["Change", "750.00"],
    ]);
    expect(r.lines[3].discount).toBe("-20.00");
  });

  it("shows refunded amount when part of the bill was refunded", () => {
    const r = buildReceipt(shop, { ...SAMPLE_SALE, refundedCents: 50000 }, { lang: "en" });
    expect(r.totals.map((t) => [t.label, t.value])).toContainEqual(["Refunded", "-500.00"]);
  });

  it("plain-text rendering keeps rows within paper width", () => {
    const text = receiptToText(buildReceipt(shop, SAMPLE_SALE, { lang: "en" }), 32);
    expect(text).toContain("Saman Stores");
    expect(text.split("\n").filter((l) => /\d\.\d\d$/.test(l)).every((l) => l.length <= 32)).toBe(true);
  });
});
