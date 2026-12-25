import { SHOP_DEFAULTS } from "@/data";
import { db, type Shop } from "./schema";

export function defaultShop(now = Date.now()): Shop {
  return {
    id: "shop",
    name: "",
    address: null,
    phone: null,
    logoImageId: null,
    receiptLogoImageId: null,
    ...SHOP_DEFAULTS,
    billCounter: 0,
    onboardedAt: null,
    lastBackupAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Read the shop settings, creating defaults on first run. */
export async function ensureShop(): Promise<Shop> {
  return db.transaction("rw", db.shop, async () => {
    const existing = await db.shop.get("shop");
    if (existing) return existing;
    const shop = defaultShop();
    await db.shop.put(shop);
    return shop;
  });
}

export type ShopPatch = Partial<Omit<Shop, "id" | "createdAt" | "billCounter">>;

export async function updateShop(patch: ShopPatch): Promise<Shop> {
  return db.transaction("rw", db.shop, async () => {
    const current = (await db.shop.get("shop")) ?? defaultShop();
    const next: Shop = { ...current, ...patch, id: "shop", updatedAt: Date.now() };
    if (patch.name !== undefined) next.name = patch.name.trim().slice(0, 80);
    await db.shop.put(next);
    return next;
  });
}
