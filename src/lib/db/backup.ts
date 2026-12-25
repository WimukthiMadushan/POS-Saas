/**
 * One-click backup & restore. The whole on-device database (including images)
 * becomes one portable .json file the owner can keep on a pen drive, Google
 * Drive or WhatsApp-to-self, and restore on any device.
 */
import { z } from "zod";
import { db, type Shop } from "./schema";

export const BACKUP_APP = "kade-pos";
export const BACKUP_FORMAT = 1;
export const BACKUP_REMINDER_DAYS = 7;

// --- base64 helpers (work in browsers and Node) ----------------------------
export function bytesToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBytes(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

// --- schema ----------------------------------------------------------------
const int = z.number().int();
const str = z.string().max(500);
const nstr = str.nullable();
const unit = z.enum(["PCS", "KG", "G", "L", "PKT"]);

const shopSchema = z.object({
  id: z.literal("shop"),
  name: z.string().max(80),
  address: nstr,
  phone: nstr,
  logoImageId: nstr,
  receiptLogoImageId: nstr,
  footerEn: nstr,
  footerSi: nstr,
  receiptLang: z.enum(["en", "si", "both"]),
  uiLang: z.enum(["en", "si"]),
  paperWidth: z.enum(["58mm", "80mm", "a4"]),
  currency: z.string().max(8),
  timezone: z.string().max(64),
  allowNegativeStock: z.boolean(),
  billCounter: int.min(0),
  onboardedAt: int.nullable(),
  lastBackupAt: int.nullable(),
  createdAt: int,
  updatedAt: int,
});

const categorySchema = z.object({ id: str, nameEn: str, nameSi: nstr, sortOrder: int, createdAt: int, updatedAt: int });

const productSchema = z.object({
  id: str, categoryId: nstr, sku: nstr, barcode: nstr, nameEn: str, nameSi: nstr, unit,
  buyPriceCents: int.min(0), sellPriceCents: int.min(0), stockMilli: int, lowStockMilli: int.min(0),
  imageId: nstr, isQuickTile: z.boolean(), isActive: z.union([z.literal(0), z.literal(1)]), createdAt: int, updatedAt: int,
});

const saleItemSchema = z.object({
  id: str, productId: nstr, nameEn: str, nameSi: nstr, unit, qtyMilli: int.positive(), refundedQtyMilli: int.min(0),
  unitPriceCents: int.min(0), buyPriceCents: int.min(0), lineDiscountCents: int.min(0), lineTotalCents: int.min(0),
});

const saleSchema = z.object({
  id: str, billNumber: int.positive(), subtotalCents: int, discountCents: int, totalCents: int, refundedCents: int,
  paymentMethod: z.enum(["CASH", "CARD", "QR"]), cashReceivedCents: int.nullable(), changeCents: int.nullable(),
  status: z.enum(["COMPLETED", "REFUNDED"]), note: nstr, items: z.array(saleItemSchema), createdAt: int, updatedAt: int,
});

const movementSchema = z.object({
  id: str, productId: str, deltaMilli: int, balanceAfterMilli: int, reason: z.enum(["SALE", "RESTOCK", "ADJUSTMENT", "REFUND"]),
  note: nstr, saleId: nstr, createdAt: int,
});

const imageSchema = z.object({ id: str, type: z.string().regex(/^image\/[a-z0-9.+-]+$/), createdAt: int, base64: z.string() });

export const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  format: z.literal(BACKUP_FORMAT),
  exportedAt: int,
  shop: shopSchema,
  categories: z.array(categorySchema),
  products: z.array(productSchema),
  sales: z.array(saleSchema),
  stockMovements: z.array(movementSchema),
  images: z.array(imageSchema),
});

export type Backup = z.infer<typeof backupSchema>;

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupError";
  }
}

// --- export ----------------------------------------------------------------
export async function createBackup(now = Date.now()): Promise<Backup> {
  return db.transaction("r", [db.shop, db.categories, db.products, db.sales, db.stockMovements, db.images], async () => {
    const shop = await db.shop.get("shop");
    if (!shop) throw new BackupError("Nothing to back up yet");
    const images = await db.images.toArray();
    return {
      app: BACKUP_APP,
      format: BACKUP_FORMAT,
      exportedAt: now,
      shop: { ...shop, lastBackupAt: now },
      categories: await db.categories.toArray(),
      products: await db.products.toArray(),
      sales: await db.sales.toArray(),
      stockMovements: await db.stockMovements.toArray(),
      images: images.map((i) => ({ id: i.id, type: i.type, createdAt: i.createdAt, base64: bytesToBase64(i.data) })),
    };
  });
}

/** Build the backup JSON and record the backup time (drives the 7-day reminder). */
export async function exportBackupJson(now = Date.now()): Promise<{ json: string; fileName: string }> {
  const backup = await createBackup(now);
  await db.shop.update("shop", { lastBackupAt: now });
  const d = new Date(now).toISOString().slice(0, 10);
  const slug = backup.shop.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "shop";
  return { json: JSON.stringify(backup), fileName: `kade-pos-backup-${slug}-${d}.json` };
}

// --- restore ---------------------------------------------------------------
export function parseBackup(json: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupError("This file is not a valid backup (.json) file");
  }
  if ((raw as { app?: unknown })?.app !== BACKUP_APP) throw new BackupError("This file is not a Kade POS backup");
  const r = backupSchema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new BackupError(`Backup file is damaged (${issue.path.join(".")}: ${issue.message})`);
  }
  return r.data;
}

/** Replace ALL data on this device with the backup (one transaction: all or nothing). */
export async function restoreBackup(json: string): Promise<{ products: number; sales: number }> {
  const b = parseBackup(json);
  const maxBill = b.sales.reduce((m, s) => Math.max(m, s.billNumber), 0);
  const shop: Shop = { ...b.shop, billCounter: Math.max(b.shop.billCounter, maxBill) };
  const images = b.images.map((i) => ({ id: i.id, type: i.type, createdAt: i.createdAt, data: base64ToBytes(i.base64) }));
  await db.transaction("rw", [db.shop, db.categories, db.products, db.sales, db.stockMovements, db.images], async () => {
    await Promise.all([db.shop.clear(), db.categories.clear(), db.products.clear(), db.sales.clear(), db.stockMovements.clear(), db.images.clear()]);
    await db.shop.put(shop);
    await db.categories.bulkAdd(b.categories);
    await db.products.bulkAdd(b.products);
    await db.sales.bulkAdd(b.sales);
    await db.stockMovements.bulkAdd(b.stockMovements);
    await db.images.bulkAdd(images);
  });
  return { products: b.products.length, sales: b.sales.length };
}

/** True when the owner should be reminded to back up (7 days since the last backup or setup). */
export function backupDue(shop: Pick<Shop, "onboardedAt" | "lastBackupAt"> | undefined, now = Date.now()): boolean {
  if (!shop?.onboardedAt) return false;
  const since = shop.lastBackupAt ?? shop.onboardedAt;
  return now - since >= BACKUP_REMINDER_DAYS * 864e5;
}
