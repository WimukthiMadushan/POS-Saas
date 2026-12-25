"use client";

import JsBarcode from "jsbarcode";
import { Printer } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useProducts } from "@/hooks/use-db";
import { generateInternalEan13, isValidEan13 } from "@/lib/barcode";
import { db, type Product } from "@/lib/db/schema";
import { useI18n } from "@/lib/i18n/client";
import { formatMoney } from "@/lib/money";

function BarcodeSvg({ code }: { code: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, code, { format: isValidEan13(code) ? "EAN13" : "CODE128", height: 40, width: 1.6, fontSize: 12, margin: 2 });
    } catch {
      JsBarcode(ref.current, code, { format: "CODE128", height: 40, width: 1.4, fontSize: 12, margin: 2 });
    }
  }, [code]);
  return <svg ref={ref} className="mx-auto max-w-full" />;
}

export function LabelSheet() {
  const { t, pickName } = useI18n();
  const all = useProducts();
  const [copies, setCopies] = useState<Record<string, number>>({});
  const products = useMemo(() => all ?? [], [all]);

  const labels = useMemo(
    () => products.flatMap((p) => Array.from({ length: copies[p.id] ?? 0 }, () => p)).filter((p) => p.barcode || p.sku),
    [products, copies],
  );

  async function assignBarcode(p: Product) {
    await db.products.update(p.id, { barcode: generateInternalEan13(), updatedAt: Date.now() });
    toast.success(t("common.saved"));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="no-print flex items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">{t("products.labels")}</h1>
        <Button onClick={() => window.print()} disabled={labels.length === 0}>
          <Printer className="h-4 w-4" /> {t("products.printLabels")} ({labels.length})
        </Button>
      </div>
      <Card className="no-print max-h-[40vh] overflow-y-auto">
        <ul className="divide-y divide-slate-100">
          {products.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2">
              <div className="flex-1">
                <div className="font-medium">{pickName(p.nameEn, p.nameSi)}</div>
                <div className="font-mono text-xs text-slate-500">{p.barcode ?? p.sku ?? "—"}</div>
              </div>
              {!p.barcode && (
                <Button size="sm" variant="ghost" onClick={() => assignBarcode(p)}>+ {t("products.barcode")}</Button>
              )}
              <label className="flex items-center gap-1 text-sm">
                {t("products.copies")}
                <Input
                  type="number"
                  min={0}
                  max={200}
                  value={copies[p.id] ?? 0}
                  onChange={(e) => setCopies((c) => ({ ...c, [p.id]: Math.max(0, Math.min(200, Number(e.target.value) || 0)) }))}
                  className="h-8 w-16"
                  disabled={!p.barcode && !p.sku}
                />
              </label>
            </li>
          ))}
        </ul>
      </Card>
      {/* A4 sheet: 3 x 8 labels (approx. 63.5 x 33.9 mm, common sticker sheets). */}
      <style>{`@media print { @page { size: A4; margin: 10mm 7mm; } }`}</style>
      <div id="print-labels" className="label-sheet grid grid-cols-3 gap-x-[2.5mm] bg-white">
        {labels.map((p, i) => (
          <div key={i} className="flex h-[33.9mm] flex-col items-center justify-center overflow-hidden border border-dashed border-slate-200 p-1 text-center print:border-0">
            <div className="line-clamp-1 text-[10px] font-semibold">{pickName(p.nameEn, p.nameSi)}</div>
            <BarcodeSvg code={p.barcode ?? p.sku!} />
            <div className="text-xs font-bold">Rs. {formatMoney(p.sellPriceCents)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
