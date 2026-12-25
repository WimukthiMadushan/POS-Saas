"use client";

import { createContext, useContext } from "react";
import type { Shop } from "@/lib/db/schema";
import type { ReceiptShop } from "@/lib/receipt";

interface ShopContextValue {
  shop: Shop;
  /** Shop data shaped for receipts (with the resolved receipt logo URL). */
  receiptShop: ReceiptShop;
  logoUrl: string | null;
  fontFamily: string;
}

const Ctx = createContext<ShopContextValue | null>(null);

export function ShopProvider({ value, children }: { value: ShopContextValue; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useShop(): ShopContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useShop must be used inside <ShopProvider>");
  return v;
}

export function toReceiptShop(shop: Shop, logoUrl: string | null): ReceiptShop {
  return {
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    logoUrl,
    footerEn: shop.footerEn,
    footerSi: shop.footerSi,
    receiptLang: shop.receiptLang,
    paperWidth: shop.paperWidth,
    timezone: shop.timezone,
  };
}
