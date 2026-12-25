/**
 * On-device database (IndexedDB via Dexie). Everything the shop owns lives
 * here: settings, products, bills, stock movements and images. Nothing is
 * sent to any server.
 *
 * Conventions:
 *  - money is integer cents (LKR x 100), quantities integer milli-units
 *    (0.250 kg = 250): exact arithmetic, no floats
 *  - timestamps are epoch milliseconds
 *  - images are stored as ArrayBuffer + MIME type (portable across browsers
 *    and trivially serialisable for backups)
 */
import Dexie, { type Table } from "dexie";
import type { Payment, Unit } from "@/lib/pos/checkout";

export type ReceiptLang = "en" | "si" | "both";
export type UiLang = "en" | "si";
export type PaperWidth = "58mm" | "80mm" | "a4";

export interface Shop {
  id: "shop";
  name: string;
  address: string | null;
  phone: string | null;
  logoImageId: string | null;
  receiptLogoImageId: string | null;
  footerEn: string | null;
  footerSi: string | null;
  receiptLang: ReceiptLang;
  uiLang: UiLang;
  paperWidth: PaperWidth;
  currency: string;
  timezone: string;
  allowNegativeStock: boolean;
  billCounter: number;
  onboardedAt: number | null;
  lastBackupAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  nameEn: string;
  nameSi: string | null;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface Product {
  id: string;
  categoryId: string | null;
  sku: string | null;
  barcode: string | null;
  nameEn: string;
  nameSi: string | null;
  unit: Unit;
  buyPriceCents: number;
  sellPriceCents: number;
  stockMilli: number;
  lowStockMilli: number;
  imageId: string | null;
  isQuickTile: boolean;
  /** 1 = active, 0 = hidden (numbers so the field can be indexed). */
  isActive: 0 | 1;
  createdAt: number;
  updatedAt: number;
}

export interface SaleItem {
  id: string;
  productId: string | null;
  nameEn: string;
  nameSi: string | null;
  unit: Unit;
  qtyMilli: number;
  refundedQtyMilli: number;
  unitPriceCents: number;
  buyPriceCents: number;
  lineDiscountCents: number;
  lineTotalCents: number;
}

export type SaleStatus = "COMPLETED" | "REFUNDED";

export interface Sale {
  id: string;
  billNumber: number;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  refundedCents: number;
  paymentMethod: Payment;
  cashReceivedCents: number | null;
  changeCents: number | null;
  status: SaleStatus;
  note: string | null;
  items: SaleItem[];
  createdAt: number;
  updatedAt: number;
}

export type StockReason = "SALE" | "RESTOCK" | "ADJUSTMENT" | "REFUND";

export interface StockMovement {
  id: string;
  productId: string;
  deltaMilli: number;
  balanceAfterMilli: number;
  reason: StockReason;
  note: string | null;
  saleId: string | null;
  createdAt: number;
}

export interface StoredImage {
  id: string;
  type: string;
  data: ArrayBuffer;
  createdAt: number;
}

export class PosDB extends Dexie {
  shop!: Table<Shop, string>;
  categories!: Table<Category, string>;
  products!: Table<Product, string>;
  sales!: Table<Sale, string>;
  stockMovements!: Table<StockMovement, string>;
  images!: Table<StoredImage, string>;

  constructor(name = "kade-pos") {
    super(name);
    this.version(1).stores({
      shop: "id",
      categories: "id, sortOrder, nameEn",
      products: "id, barcode, sku, nameEn, categoryId, isActive",
      sales: "id, &billNumber, createdAt, status",
      stockMovements: "id, productId, saleId, createdAt",
      images: "id",
    });
  }
}

export const db = new PosDB();

export const ALL_TABLES = ["shop", "categories", "products", "sales", "stockMovements", "images"] as const;
