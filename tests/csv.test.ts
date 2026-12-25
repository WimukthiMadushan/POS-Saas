import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { neutralizeCell, parseProductCsv, productsToCsv } from "@/lib/csv";

const HEADER = "sku,barcode,name_en,name_si,category_en,category_si,unit,buy_price,sell_price,stock_qty,low_stock_threshold,quick_tile";

describe("parseProductCsv", () => {
  it("parses valid rows including Sinhala text and aliases", () => {
    const csv = [
      HEADER,
      "SUG-1,4790000000001,Sugar,සීනි,Groceries,සිල්ලර බඩු,kg,245,270,40.5,10,yes",
      "TEA-1,,Tea 100g,තේ කොළ,Drinks,,packet,\"1,240.00\",\"Rs. 1,280\",30,5,no",
    ].join("\n");
    const r = parseProductCsv(csv);
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ nameSi: "සීනි", unit: "KG", sellPrice: "270", stockQty: "40.5", isQuickTile: true, row: 2 });
    expect(r.rows[1]).toMatchObject({ unit: "PKT", buyPrice: "1240.00", sellPrice: "1280", barcode: null, isQuickTile: false });
  });

  it("accepts columns in any order with BOM and different header spacing", () => {
    const r = parseProductCsv("\uFEFFSell Price,Name EN\n100,Soap");
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ nameEn: "Soap", sellPrice: "100", unit: "PCS" });
  });

  it("reports row-level errors with row numbers and field names", () => {
    const csv = [
      HEADER,
      ",,,සීනි,,,KG,245,270,1,0,", // missing name_en
      ",,Rice,,,,BOX,1,2,1,0,", // bad unit
      ",,Dhal,,,,KG,abc,-5,1.2345,0,", // bad prices / qty
      ",,Soap,,,,PCS,10,20,1.5,0,", // fractional stock for PCS
      ",,Good,,,,PCS,10,20,3,0,",
    ].join("\n");
    const r = parseProductCsv(csv);
    expect(r.rows.map((x) => x.nameEn)).toEqual(["Good"]);
    const by = (row: number) => r.errors.filter((e) => e.row === row).map((e) => e.field).sort();
    expect(by(2)).toEqual(["name_en"]);
    expect(by(3)).toEqual(["unit"]);
    expect(by(4)).toEqual(["buy_price", "sell_price", "stock_qty"].sort());
    expect(by(5)).toEqual(["stock_qty"]);
  });

  it("flags duplicate barcodes and SKUs within the file", () => {
    const r = parseProductCsv([HEADER, "A,111,One,,,,PCS,1,2,0,0,", "A,111,Two,,,,PCS,1,2,0,0,"].join("\n"));
    expect(r.rows).toHaveLength(1);
    expect(r.errors.map((e) => e.field).sort()).toEqual(["barcode", "sku"]);
    expect(r.errors[0].message).toMatch(/row 2/);
  });

  it("rejects formula cells (CSV injection)", () => {
    const r = parseProductCsv(["name_en,sell_price,name_si", '=HYPERLINK("http://evil"),10,x', "Ok,10,=cmd|' /C calc'!A0"].join("\n"));
    expect(r.rows).toHaveLength(0);
    expect(r.errors.map((e) => [e.row, e.field])).toEqual([[2, "name_en"], [3, "name_si"]]);
    expect(r.errors[0].message).toMatch(/formula/i);
  });

  it("requires the name_en and sell_price columns", () => {
    expect(parseProductCsv("foo,bar\n1,2").errors[0]).toMatchObject({ field: "name_en" });
    expect(parseProductCsv("name_en\nSoap").errors[0]).toMatchObject({ field: "sell_price" });
  });

  it("rejects too many rows", () => {
    const rows = Array.from({ length: 5001 }, (_, i) => `P${i},1`);
    expect(parseProductCsv(["name_en,sell_price", ...rows].join("\n")).errors[0].message).toMatch(/Too many rows/);
  });
});

describe("CSV export", () => {
  it("neutralizes formula-looking cells", () => {
    expect(neutralizeCell("=1+1")).toBe("'=1+1");
    expect(neutralizeCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(neutralizeCell("+94")).toBe("'+94");
    expect(neutralizeCell("Sugar")).toBe("Sugar");
    expect(neutralizeCell(null)).toBe("");
  });

  it("round-trips through import (Sinhala preserved, negative stock restored)", () => {
    const csv = productsToCsv([
      { sku: "S1", barcode: "123", nameEn: "Sugar", nameSi: "සීනි", categoryEn: "Groceries", categorySi: null, unit: "KG", buyPrice: "245", sellPrice: "270", stockQty: "-2.5", lowStockThreshold: "10", isQuickTile: true },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const parsed = Papa.parse<string[]>(csv.replace(/^\uFEFF/, "").trim()).data;
    expect(parsed[1][9]).toBe("'-2.5");
    const r = parseProductCsv(csv);
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ nameSi: "සීනි", stockQty: "-2.5", isQuickTile: true });
  });
});
