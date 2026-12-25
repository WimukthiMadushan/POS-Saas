import { describe, expect, it } from "vitest";
import { centsToDecimal, divRound, formatMoney, lineGross, milliToDecimal, toCents, toMilli } from "@/lib/money";

describe("money", () => {
  it("parses decimal strings to integer cents exactly", () => {
    expect(toCents("12")).toBe(1200);
    expect(toCents("12.5")).toBe(1250);
    expect(toCents("0.1")).toBe(10);
    expect(toCents("1,250.75")).toBe(125075);
    expect(toCents("-3.05")).toBe(-305);
  });

  it("rejects more than 2 decimals and garbage", () => {
    expect(() => toCents("1.005")).toThrow();
    expect(() => toCents("abc")).toThrow();
    expect(() => toCents("")).toThrow();
  });

  it("parses quantities to milli-units", () => {
    expect(toMilli("0.25")).toBe(250);
    expect(toMilli("1.125")).toBe(1125);
    expect(toMilli("3")).toBe(3000);
    expect(() => toMilli("0.0001")).toThrow();
  });

  it("formats back to decimal strings", () => {
    expect(centsToDecimal(1250)).toBe("12.50");
    expect(centsToDecimal(-5)).toBe("-0.05");
    expect(milliToDecimal(250)).toBe("0.25");
    expect(milliToDecimal(1000)).toBe("1");
    expect(milliToDecimal(-1500)).toBe("-1.5");
  });

  it("avoids float errors (0.1 + 0.2)", () => {
    expect(centsToDecimal(toCents("0.1") + toCents("0.2"))).toBe("0.30");
  });

  it("rounds half up", () => {
    expect(divRound(5, 10)).toBe(1);
    expect(divRound(4, 10)).toBe(0);
    expect(divRound(-5, 10)).toBe(-1);
    // 0.333 kg x Rs 250.00 = 83.25
    expect(lineGross(25000, 333)).toBe(8325);
    // 0.125 kg x Rs 99.99 = 12.49875 -> 12.50
    expect(lineGross(9999, 125)).toBe(1250);
  });

  it("formats money with grouping", () => {
    expect(formatMoney(123456789)).toBe("1,234,567.89");
    expect(formatMoney(5, { currency: "LKR" })).toBe("LKR 0.05");
  });
});
