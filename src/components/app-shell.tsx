"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { AppNav } from "@/components/app-nav";
import { ShopProvider, toReceiptShop } from "@/components/shop-context";
import { notoSinhala } from "@/app/fonts";
import { useImageUrl, useShopRecord } from "@/hooks/use-db";
import { ensureShop } from "@/lib/db/settings";
import { requestPersistentStorage } from "@/lib/db/storage";
import { useI18n } from "@/lib/i18n/client";

let persistRequested = false;

/** Loads the on-device shop, sends first-run users to /setup, and provides shop context. */
export function AppShell({ children, requireOnboarded = true }: { children: React.ReactNode; requireOnboarded?: boolean }) {
  const router = useRouter();
  const { locale, setLocale } = useI18n();
  const shop = useShopRecord();
  const logoUrl = useImageUrl(shop?.logoImageId);
  const receiptLogoUrl = useImageUrl(shop?.receiptLogoImageId);

  useEffect(() => {
    void ensureShop();
    if (!persistRequested) {
      persistRequested = true;
      void requestPersistentStorage();
    }
  }, []);

  useEffect(() => {
    if (shop && requireOnboarded && !shop.onboardedAt) router.replace("/setup");
  }, [shop, requireOnboarded, router]);

  // Keep the UI language in step with the shop setting (e.g. after a restore on a new device).
  useEffect(() => {
    if (shop?.onboardedAt && shop.uiLang !== locale && !localStorage.getItem("kade-pos-locale")) setLocale(shop.uiLang);
  }, [shop, locale, setLocale]);

  const value = useMemo(
    () =>
      shop
        ? { shop, logoUrl, receiptShop: toReceiptShop(shop, receiptLogoUrl ?? logoUrl), fontFamily: notoSinhala.style.fontFamily }
        : null,
    [shop, logoUrl, receiptLogoUrl],
  );

  if (!value || (requireOnboarded && !value.shop.onboardedAt)) {
    return <main className="flex min-h-screen items-center justify-center text-slate-500">Kade POS…</main>;
  }
  return <ShopProvider value={value}>{children}</ShopProvider>;
}

export function PosChrome({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <div className="flex min-h-screen flex-col">
        <AppNav />
        <div className="flex-1">{children}</div>
      </div>
    </AppShell>
  );
}
