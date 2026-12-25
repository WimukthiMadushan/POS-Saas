"use client";

import { Download, Minus, Plus, Tag, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { Table, Td, Th } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { ProductForm } from "@/components/products/product-form";
import { CsvImportDialog } from "@/components/products/csv-import-dialog";
import { useCategories, useProducts } from "@/hooks/use-db";
import { exportProductsCsv } from "@/lib/db/export";
import { adjustStock, deactivateProduct } from "@/lib/db/products";
import type { Product } from "@/lib/db/schema";
import { downloadText } from "@/lib/download";
import { useI18n } from "@/lib/i18n/client";
import { formatMoney, formatQty } from "@/lib/money";
import { parseQtyInput } from "@/lib/pos/cart";

export function ProductsManager() {
  const { t, pickName } = useI18n();
  const all = useProducts();
  const categories = useCategories();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [adjust, setAdjust] = useState<{ p: Product; dir: 1 | -1 } | null>(null);
  const [adjQty, setAdjQty] = useState("1");
  const [adjReason, setAdjReason] = useState<"RESTOCK" | "ADJUSTMENT">("RESTOCK");

  const products = useMemo(() => {
    const list = all ?? [];
    const s = q.trim().toLowerCase();
    return s
      ? list.filter((p) => p.nameEn.toLowerCase().includes(s) || (p.nameSi ?? "").includes(q.trim()) || (p.barcode ?? "").includes(s) || (p.sku ?? "").toLowerCase().includes(s))
      : list;
  }, [all, q]);
  const catName = (id: string | null) => {
    const c = categories?.find((x) => x.id === id);
    return c ? pickName(c.nameEn, c.nameSi) : "";
  };

  async function submitAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjust) return;
    const milli = parseQtyInput(adjQty, adjust.p.unit);
    if (milli == null) return toast.error(t("pos.enterQty"));
    try {
      await adjustStock(adjust.p.id, milli * adjust.dir, adjust.dir === 1 ? adjReason : "ADJUSTMENT");
      setAdjust(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("common.error"));
    }
  }

  async function hide(p: Product) {
    if (!confirm(`${t("products.deactivate")}: ${p.nameEn}?`)) return;
    await deactivateProduct(p.id);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">{t("products.title")}</h1>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("common.search")} className="w-56" />
        <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> {t("products.add")}</Button>
        <Button variant="secondary" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4" /> {t("common.import")}</Button>
        <Button variant="secondary" onClick={async () => downloadText(`products-${new Date().toISOString().slice(0, 10)}.csv`, await exportProductsCsv())}>
          <Download className="h-4 w-4" /> {t("common.export")}
        </Button>
        <Button variant="secondary" asChild><Link href="/products/labels"><Tag className="h-4 w-4" /> {t("products.labels")}</Link></Button>
      </div>

      <Card>
        {products.length === 0 ? (
          <p className="p-8 text-center text-slate-500">{all === undefined ? t("common.loading") : t("products.empty")}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("products.nameEn")}</Th>
                <Th className="hidden md:table-cell">{t("products.barcode")}</Th>
                <Th className="hidden lg:table-cell">{t("products.category")}</Th>
                <Th className="text-right">{t("products.buyPrice")}</Th>
                <Th className="text-right">{t("products.sellPrice")}</Th>
                <Th className="text-center">{t("products.stock")}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const low = p.stockMilli <= p.lowStockMilli;
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <Td>
                      <div className="font-medium">{p.nameEn}</div>
                      {p.nameSi && <div className="text-sm text-slate-500">{p.nameSi}</div>}
                    </Td>
                    <Td className="hidden font-mono text-xs md:table-cell">{p.barcode ?? p.sku ?? ""}</Td>
                    <Td className="hidden lg:table-cell">{catName(p.categoryId)}</Td>
                    <Td className="text-right tabular-nums">{formatMoney(p.buyPriceCents)}</Td>
                    <Td className="text-right font-medium tabular-nums">{formatMoney(p.sellPriceCents)}</Td>
                    <Td>
                      <div className="flex items-center justify-center gap-1">
                        <button className="rounded border border-slate-300 p-1 hover:bg-slate-100" onClick={() => { setAdjust({ p, dir: -1 }); setAdjQty("1"); }} aria-label={t("products.removeStock")}>
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-16 text-center tabular-nums">
                          {formatQty(p.stockMilli)} <span className="text-xs text-slate-500">{t(`units.${p.unit}`)}</span>
                        </span>
                        <button className="rounded border border-slate-300 p-1 hover:bg-slate-100" onClick={() => { setAdjust({ p, dir: 1 }); setAdjQty("1"); setAdjReason("RESTOCK"); }} aria-label={t("products.addStock")}>
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        {p.stockMilli <= 0 ? <Badge color="red">{t("pos.outOfStock")}</Badge> : low ? <Badge color="amber">{t("pos.lowStock")}</Badge> : null}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap text-right">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>{t("common.edit")}</Button>
                      <Button size="sm" variant="ghost" onClick={() => hide(p)}>{t("products.deactivate")}</Button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {editing && (
        <ProductForm
          product={editing === "new" ? null : editing}
          categories={categories ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      )}
      <CsvImportDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={() => setImportOpen(false)} />

      <Dialog
        open={!!adjust}
        onOpenChange={(o) => !o && setAdjust(null)}
        title={`${adjust?.dir === 1 ? t("products.addStock") : t("products.removeStock")}: ${adjust ? pickName(adjust.p.nameEn, adjust.p.nameSi) : ""}`}
      >
        <form onSubmit={submitAdjust} className="space-y-3">
          <Field label={`${t("pos.qty")} (${adjust ? t(`units.${adjust.p.unit}`) : ""})`}>
            <Input value={adjQty} onChange={(e) => setAdjQty(e.target.value)} inputMode="decimal" autoFocus className="h-12 text-lg" />
          </Field>
          {adjust?.dir === 1 && (
            <Select value={adjReason} onChange={(e) => setAdjReason(e.target.value as "RESTOCK" | "ADJUSTMENT")}>
              <option value="RESTOCK">Restock / new delivery</option>
              <option value="ADJUSTMENT">Count correction</option>
            </Select>
          )}
          <Button type="submit" className="w-full">{t("common.save")}</Button>
        </form>
      </Dialog>
    </div>
  );
}
