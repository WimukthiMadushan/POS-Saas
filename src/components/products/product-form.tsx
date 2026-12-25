"use client";

/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useImageUrl } from "@/hooks/use-db";
import { compressProductImage, saveImage } from "@/lib/db/images";
import { addCategory, saveProduct, ValidationError } from "@/lib/db/products";
import type { Category, Product } from "@/lib/db/schema";
import { useI18n } from "@/lib/i18n/client";
import { centsToDecimal, milliToDecimal } from "@/lib/money";
import type { Unit } from "@/lib/pos/checkout";

const UNITS: Unit[] = ["PCS", "KG", "G", "L", "PKT"];

export function ProductForm({
  product,
  categories,
  onClose,
  onSaved,
}: {
  product: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, pickName } = useI18n();
  const [form, setForm] = useState({
    nameEn: product?.nameEn ?? "",
    nameSi: product?.nameSi ?? "",
    sku: product?.sku ?? "",
    barcode: product?.barcode ?? "",
    categoryId: product?.categoryId ?? "",
    unit: (product?.unit ?? "PCS") as Unit,
    buyPrice: product ? centsToDecimal(product.buyPriceCents) : "",
    sellPrice: product ? centsToDecimal(product.sellPriceCents) : "",
    stockQty: "0",
    lowStockThreshold: product ? milliToDecimal(product.lowStockMilli) : "0",
    isQuickTile: product?.isQuickTile ?? false,
    imageId: product?.imageId ?? null,
  });
  const [cats, setCats] = useState(categories);
  const [newCat, setNewCat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imageUrl = useImageUrl(form.imageId);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function upload(file: File) {
    try {
      set("imageId", await saveImage(await compressProductImage(file)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    }
  }

  async function createCategory() {
    if (!newCat.trim()) return;
    const c = await addCategory(newCat);
    setCats((list) => [...list.filter((x) => x.id !== c.id), c]);
    set("categoryId", c.id);
    setNewCat("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveProduct({ ...form, buyPrice: form.buyPrice || "0" }, product?.id);
      toast.success(t("common.saved"));
      onSaved();
    } catch (err) {
      setError(err instanceof ValidationError ? `${err.field ? `${err.field}: ` : ""}${err.message}` : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={product ? t("products.edit") : t("products.add")} className="max-w-2xl">
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
        <Field label={t("products.nameEn")}>
          <Input value={form.nameEn} onChange={(e) => set("nameEn", e.target.value)} required maxLength={120} autoFocus />
        </Field>
        <Field label={t("products.nameSi")}>
          <Input value={form.nameSi} onChange={(e) => set("nameSi", e.target.value)} maxLength={120} lang="si" />
        </Field>
        <Field label={t("products.barcode")}>
          <Input value={form.barcode} onChange={(e) => set("barcode", e.target.value)} maxLength={64} />
        </Field>
        <Field label={t("products.sku")}>
          <Input value={form.sku} onChange={(e) => set("sku", e.target.value)} maxLength={64} />
        </Field>
        <Field label={t("products.category")}>
          <Select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
            <option value="">{t("common.none")}</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>{pickName(c.nameEn, c.nameSi)}</option>
            ))}
          </Select>
          <div className="mt-1 flex gap-1">
            <Input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder={t("products.newCategory")} className="h-8" />
            <Button size="sm" variant="secondary" onClick={createCategory}>{t("common.add")}</Button>
          </div>
        </Field>
        <Field label={t("products.unit")}>
          <Select value={form.unit} onChange={(e) => set("unit", e.target.value as Unit)}>
            {UNITS.map((u) => (
              <option key={u} value={u}>{u} ({t(`units.${u}`)})</option>
            ))}
          </Select>
        </Field>
        <Field label={t("products.buyPrice")}>
          <Input value={form.buyPrice} onChange={(e) => set("buyPrice", e.target.value)} inputMode="decimal" placeholder="0.00" />
        </Field>
        <Field label={t("products.sellPrice")}>
          <Input value={form.sellPrice} onChange={(e) => set("sellPrice", e.target.value)} inputMode="decimal" required placeholder="0.00" />
        </Field>
        {!product && (
          <Field label={t("products.stock")}>
            <Input value={form.stockQty} onChange={(e) => set("stockQty", e.target.value)} inputMode="decimal" />
          </Field>
        )}
        <Field label={t("products.lowStockThreshold")}>
          <Input value={form.lowStockThreshold} onChange={(e) => set("lowStockThreshold", e.target.value)} inputMode="decimal" />
        </Field>
        <Field label={t("products.image")} className="sm:col-span-2">
          <div className="flex items-center gap-3">
            {imageUrl && <img src={imageUrl} alt="" className="h-14 w-14 rounded object-cover" />}
            <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} className="text-sm" />
            {form.imageId && <Button size="sm" variant="ghost" onClick={() => set("imageId", null)}>{t("common.delete")}</Button>}
          </div>
        </Field>
        <Checkbox label={t("products.quickTile")} checked={form.isQuickTile} onChange={(e) => set("isQuickTile", e.target.checked)} className="sm:col-span-2" />
        {error && <p className="text-sm text-red-600 sm:col-span-2" role="alert">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={busy}>{busy ? t("common.saving") : t("common.save")}</Button>
        </div>
      </form>
    </Dialog>
  );
}
