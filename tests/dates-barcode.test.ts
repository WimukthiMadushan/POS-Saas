import { describe, expect, it } from "vitest";
import { addDays, dayRange, zonedDayStart, zonedToday } from "@/lib/dates";
import { ean13CheckDigit, generateInternalEan13, isValidEan13 } from "@/lib/barcode";

describe("dates", () => {
  it("local midnight in Colombo (UTC+5:30)", () => {
    expect(zonedDayStart("2026-12-25", "Asia/Colombo").toISOString()).toBe("2026-12-24T18:30:00.000Z");
  });
  it("inclusive day range", () => {
    const { start, end } = dayRange("2026-12-01", "2026-12-01", "Asia/Colombo");
    expect(end.getTime() - start.getTime()).toBe(864e5);
    expect(() => dayRange("2026-12-02", "2026-12-01", "Asia/Colombo")).toThrow();
    expect(() => dayRange("2024-01-01", "2026-01-01", "Asia/Colombo")).toThrow(/too long/);
  });
  it("today in a timezone and day arithmetic", () => {
    expect(zonedToday("Asia/Colombo", new Date("2026-12-24T19:00:00Z"))).toBe("2026-12-25");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("barcodes", () => {
  it("computes EAN-13 check digits", () => {
    expect(ean13CheckDigit("400638133393")).toBe(1);
    expect(isValidEan13("4006381333931")).toBe(true);
    expect(isValidEan13("4006381333932")).toBe(false);
  });
  it("generates valid in-store codes (prefix 2)", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateInternalEan13();
      expect(code).toMatch(/^2\d{12}$/);
      expect(isValidEan13(code)).toBe(true);
    }
  });
});
