/**
 * Built-in data shipped with the app, one JSON file per kind of data:
 *
 *   categories.json     starter product categories (EN + SI names)
 *   products.json       100 starter products (prices in LKR, stock in units/kg/l)
 *   shop-defaults.json  default shop and receipt settings for a new device
 *
 * Edit the JSON files to change what a new shop starts with. Every file is
 * checked here when it is loaded, so a typo fails the tests and the build
 * instead of reaching a shop.
 */
import { z } from "zod";
import { isValidEan13 } from "@/lib/barcode";
import categoriesJson from "./categories.json";
import productsJson from "./products.json";
import shopDefaultsJson from "./shop-defaults.json";

const money = z.string().regex(/^\d+(\.\d{1,2})?$/, "price like 250 or 250.00");
const qty = z.string().regex(/^\d+(\.\d{1,3})?$/, "quantity like 10 or 0.5");

export const categorySchema = z.object({
  key: z.string().regex(/^[a-z]+$/),
  nameEn: z.string().min(1).max(60),
  nameSi: z.string().min(1).max(60),
});

export const starterProductSchema = z.object({
  sku: z.string().regex(/^[A-Z]{3}-\d{3}$/),
  barcode: z.string().refine(isValidEan13, "invalid EAN-13 barcode").nullable(),
  category: z.string(),
  nameEn: z.string().min(1).max(120),
  nameSi: z.string().min(1).max(120),
  unit: z.enum(["PCS", "KG", "G", "L", "PKT"]),
  buyPrice: money,
  sellPrice: money,
  stock: qty,
  lowStock: qty,
  quickTile: z.boolean(),
});

export const shopDefaultsSchema = z.object({
  footerEn: z.string().max(200),
  footerSi: z.string().max(200),
  receiptLang: z.enum(["en", "si", "both"]),
  uiLang: z.enum(["en", "si"]),
  paperWidth: z.enum(["58mm", "80mm", "a4"]),
  currency: z.string().max(8),
  timezone: z.string().max(64),
  allowNegativeStock: z.boolean(),
});

export type StarterCategory = z.infer<typeof categorySchema>;
export type StarterProduct = z.infer<typeof starterProductSchema>;
export type ShopDefaults = z.infer<typeof shopDefaultsSchema>;

export const STARTER_CATEGORIES: StarterCategory[] = z.array(categorySchema).parse(categoriesJson);
export const STARTER_PRODUCTS: StarterProduct[] = z.array(starterProductSchema).parse(productsJson);
export const SHOP_DEFAULTS: ShopDefaults = shopDefaultsSchema.parse(shopDefaultsJson);
