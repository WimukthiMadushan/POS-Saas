import { describe, expect, it } from "vitest";
import en from "@/lib/i18n/en.json";
import si from "@/lib/i18n/si.json";
import { flattenKeys, getDictionary, translate } from "@/lib/i18n";

describe("i18n dictionaries", () => {
  it("Sinhala and English have exactly the same keys", () => {
    expect(flattenKeys(si).sort()).toEqual(flattenKeys(en).sort());
  });

  it("no empty strings", () => {
    const empty = (d: object) => flattenKeys(d).filter((k) => !translate(d as typeof en, k as never));
    expect(empty(en)).toEqual([]);
    expect(empty(si)).toEqual([]);
  });

  it("translates and falls back", () => {
    expect(translate(getDictionary("si"), "nav.pos")).toBe("බිල්පත්");
    expect(translate(getDictionary("en"), "nav.pos")).toBe("Billing");
    expect(translate(getDictionary("en"), "missing.key" as never)).toBe("missing.key");
  });
});
