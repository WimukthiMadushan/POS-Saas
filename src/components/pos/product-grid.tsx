"use client";

/* eslint-disable @next/next/no-img-element */
import { useImageUrl } from "@/hooks/use-db";
import type { Category, Product } from "@/lib/db/schema";
import { useI18n } from "@/lib/i18n/client";
import { formatMoney, formatQty } from "@/lib/money";
import { cn } from "@/lib/utils";

function Thumb({ id }: { id: string }) {
  const url = useImageUrl(id);
  return url ? <img src={url} alt="" className="h-10 w-10 shrink-0 rounded object-cover" /> : null;
}

export function ProductGrid({
  products,
  categories,
  activeCategory,
  onCategory,
  onPick,
}: {
  products: Product[];
  categories: Category[];
  activeCategory: string;
  onCategory: (id: string) => void;
  onPick: (p: Product) => void;
}) {
  const { t, pickName } = useI18n();
  const tabs = [
    { id: "quick", label: t("pos.quickItems") },
    { id: "all", label: t("pos.allItems") },
    ...categories.map((c) => ({ id: c.id, label: pickName(c.nameEn, c.nameSi) })),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 overflow-x-auto px-3 pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onCategory(tab.id)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium",
              activeCategory === tab.id ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="grid flex-1 auto-rows-min grid-cols-2 gap-2 overflow-y-auto px-3 pb-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {products.map((p) => {
          const low = p.stockMilli <= p.lowStockMilli;
          return (
            <button
              key={p.id}
              onClick={() => onPick(p)}
              className="flex min-h-[5.5rem] flex-col justify-between rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-sm transition active:scale-[0.98] hover:border-brand-500"
            >
              <div className="flex items-start gap-2">
                {p.imageId && <Thumb id={p.imageId} />}
                <div className="line-clamp-2 text-sm font-medium leading-snug">{pickName(p.nameEn, p.nameSi)}</div>
              </div>
              <div className="mt-1 flex items-end justify-between">
                <span className="font-semibold tabular-nums">
                  {formatMoney(p.sellPriceCents)}
                  <span className="text-xs font-normal text-slate-500">/{t(`units.${p.unit}`)}</span>
                </span>
                <span className={cn("text-xs tabular-nums", p.stockMilli <= 0 ? "text-red-600" : low ? "text-amber-600" : "text-slate-400")}>
                  {formatQty(p.stockMilli)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
