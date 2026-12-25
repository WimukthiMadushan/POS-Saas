"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { ReceiptView } from "@/components/receipt/receipt-view";
import { toReceiptShop } from "@/components/shop-context";
import { useImageUrl } from "@/hooks/use-db";
import { compressLogo, deleteImage, saveImage } from "@/lib/db/images";
import type { PaperWidth, Shop } from "@/lib/db/schema";
import { updateShop, type ShopPatch } from "@/lib/db/settings";
import { useI18n } from "@/lib/i18n/client";
import { buildReceipt } from "@/lib/receipt";
import { SAMPLE_SALE } from "@/lib/sample-receipt";

export type ShopDraft = Pick<
  Shop,
  "name" | "address" | "phone" | "logoImageId" | "receiptLogoImageId" | "footerEn" | "footerSi" | "receiptLang" | "paperWidth"
>;

function draftOf(shop: Shop): ShopDraft {
  return {
    name: shop.name,
    address: shop.address,
    phone: shop.phone,
    logoImageId: shop.logoImageId,
    receiptLogoImageId: shop.receiptLogoImageId,
    footerEn: shop.footerEn,
    footerSi: shop.footerSi,
    receiptLang: shop.receiptLang,
    paperWidth: shop.paperWidth,
  };
}

export function useShopDraft(shop: Shop) {
  return useState<ShopDraft>(() => draftOf(shop));
}

const clean = (s: string | null) => (s && s.trim() ? s.trim() : null);

/** Save the draft; old logo images that were replaced are deleted. */
export async function saveShop(previous: Shop, draft: ShopDraft, extra: ShopPatch = {}) {
  if (draft.name.trim().length < 2) throw new Error("Shop name is too short");
  await updateShop({
    ...extra,
    name: draft.name.trim(),
    address: clean(draft.address),
    phone: clean(draft.phone),
    footerEn: clean(draft.footerEn),
    footerSi: clean(draft.footerSi),
    logoImageId: draft.logoImageId,
    receiptLogoImageId: draft.receiptLogoImageId,
    receiptLang: draft.receiptLang,
    paperWidth: draft.paperWidth,
  });
  if (previous.logoImageId && previous.logoImageId !== draft.logoImageId) await deleteImage(previous.logoImageId);
  if (previous.receiptLogoImageId && previous.receiptLogoImageId !== draft.receiptLogoImageId) await deleteImage(previous.receiptLogoImageId);
}

export function BrandingFields({ draft, setDraft }: { draft: ShopDraft; setDraft: (d: ShopDraft) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const logoUrl = useImageUrl(draft.logoImageId);
  const set = <K extends keyof ShopDraft>(k: K, v: ShopDraft[K]) => setDraft({ ...draft, [k]: v });

  async function upload(file: File) {
    setBusy(true);
    try {
      const { display, receipt } = await compressLogo(file);
      const [logoImageId, receiptLogoImageId] = await Promise.all([saveImage(display), saveImage(receipt)]);
      setDraft({ ...draft, logoImageId, receiptLogoImageId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("setup.shopName")} className="sm:col-span-2">
        <Input value={draft.name} onChange={(e) => set("name", e.target.value)} required maxLength={80} />
      </Field>
      <Field label={t("setup.address")} className="sm:col-span-2">
        <Input value={draft.address ?? ""} onChange={(e) => set("address", e.target.value)} maxLength={200} />
      </Field>
      <Field label={t("setup.phone")}>
        <Input value={draft.phone ?? ""} onChange={(e) => set("phone", e.target.value)} inputMode="tel" maxLength={40} />
      </Field>
      <Field label={t("setup.logo")}>
        <div className="flex items-center gap-2">
          {logoUrl && <img src={logoUrl} alt="" className="h-10 w-16 rounded object-contain ring-1 ring-slate-200" />}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }}
            className="text-sm"
          />
          {draft.logoImageId && (
            <Button size="sm" variant="ghost" onClick={() => setDraft({ ...draft, logoImageId: null, receiptLogoImageId: null })}>{t("common.delete")}</Button>
          )}
        </div>
      </Field>
      <Field label={t("setup.footerEn")}>
        <Input value={draft.footerEn ?? ""} onChange={(e) => set("footerEn", e.target.value)} maxLength={200} />
      </Field>
      <Field label={t("setup.footerSi")}>
        <Input value={draft.footerSi ?? ""} onChange={(e) => set("footerSi", e.target.value)} maxLength={200} lang="si" />
      </Field>
    </div>
  );
}

export function ReceiptFields({ shop, draft, setDraft }: { shop: Shop; draft: ShopDraft; setDraft: (d: ShopDraft) => void }) {
  const { t } = useI18n();
  const receiptLogoUrl = useImageUrl(draft.receiptLogoImageId);
  const previewShop = toReceiptShop({ ...shop, ...draft }, receiptLogoUrl);
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_auto]">
      <div className="space-y-3">
        <Field label={t("setup.receiptLang")}>
          <div className="grid grid-cols-3 gap-2">
            {(["si", "en", "both"] as const).map((l) => (
              <Button key={l} variant={draft.receiptLang === l ? "primary" : "secondary"} onClick={() => setDraft({ ...draft, receiptLang: l })}>
                {t(`receiptLang.${l}`)}
              </Button>
            ))}
          </div>
        </Field>
        <Field label={t("setup.paperWidth")}>
          <Select value={draft.paperWidth} onChange={(e) => setDraft({ ...draft, paperWidth: e.target.value as PaperWidth })}>
            <option value="58mm">58 mm</option>
            <option value="80mm">80 mm</option>
            <option value="a4">A4</option>
          </Select>
        </Field>
      </div>
      <div>
        <div className="mb-1 text-sm font-medium text-slate-700">{t("setup.preview")}</div>
        <div className="max-h-[28rem] overflow-auto rounded-lg bg-slate-100 p-3">
          <ReceiptView data={buildReceipt(previewShop, SAMPLE_SALE, { paperWidth: draft.paperWidth === "a4" ? "80mm" : draft.paperWidth })} className="shadow" />
        </div>
      </div>
    </div>
  );
}

export function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardBody>{children}</CardBody>
    </Card>
  );
}
