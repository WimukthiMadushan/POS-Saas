"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useShop } from "@/components/shop-context";
import { ReceiptActions } from "@/components/receipt/receipt-actions";
import { ReceiptView } from "@/components/receipt/receipt-view";
import { CartPanel } from "@/components/pos/cart-panel";
import { PaymentDialog } from "@/components/pos/payment-dialog";
import { ProductGrid } from "@/components/pos/product-grid";
import { useCategories, useProducts } from "@/hooks/use-db";
import type { Product } from "@/lib/db/schema";
import { checkout } from "@/lib/db/sales";
import { useI18n } from "@/lib/i18n/client";
import { cartTotals, parseQtyInput } from "@/lib/pos/cart";
import { CheckoutError, isFractionalUnit, type Payment } from "@/lib/pos/checkout";
import { getPrintSettings, printReceipt } from "@/lib/print";
import { buildReceipt, type ReceiptData } from "@/lib/receipt";
import { uuid } from "@/lib/utils";
import { useCart } from "@/stores/cart-store";

function matches(p: Product, q: string): boolean {
  const s = q.toLowerCase();
  return (
    p.nameEn.toLowerCase().includes(s) ||
    (p.nameSi ?? "").includes(q) ||
    (p.barcode ?? "").includes(q) ||
    (p.sku ?? "").toLowerCase().includes(s)
  );
}

export function PosScreen() {
  const { t, pickName } = useI18n();
  const { receiptShop, fontFamily } = useShop();
  const cart = useCart();
  const allProducts = useProducts();
  const categories = useCategories();

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("quick");
  const [weighing, setWeighing] = useState<Product | null>(null);
  const [weightText, setWeightText] = useState("");
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ReceiptData | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const products = useMemo(() => allProducts ?? [], [allProducts]);

  const byCode = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of products) {
      if (p.barcode) m.set(p.barcode, p);
      if (p.sku) m.set(p.sku.toLowerCase(), p);
    }
    return m;
  }, [products]);

  const visible = useMemo(() => {
    const q = query.trim();
    if (q) return products.filter((p) => matches(p, q)).slice(0, 60);
    if (category === "quick") {
      const quick = products.filter((p) => p.isQuickTile);
      return quick.length ? quick : products.slice(0, 30);
    }
    if (category === "all") return products;
    return products.filter((p) => p.categoryId === category);
  }, [products, query, category]);

  const focusSearch = useCallback(() => setTimeout(() => searchRef.current?.focus(), 50), []);

  const pick = useCallback(
    (p: Product) => {
      if (isFractionalUnit(p.unit)) {
        setWeighing(p);
        setWeightText("");
        return;
      }
      useCart.getState().add(p);
      setQuery("");
      focusSearch();
    },
    [focusSearch],
  );

  /** Enter in the search box: barcode scanners type the code and press Enter. */
  const onSearchEnter = () => {
    const q = query.trim();
    if (!q) return;
    const exact = byCode.get(q) ?? byCode.get(q.toLowerCase());
    if (exact) return pick(exact);
    if (visible.length === 1) return pick(visible[0]);
    if (visible.length === 0) toast.error(`${t("pos.notFound")} "${q}"`);
  };

  // Keyboard shortcuts: F2 search, F4 pay, F8 hold.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "F4" && useCart.getState().lines.length) { e.preventDefault(); setPaying(true); }
      if (e.key === "F8") { e.preventDefault(); useCart.getState().hold(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function complete(method: Payment, cashReceivedCents: number | null) {
    const state = useCart.getState();
    const totals = cartTotals(state);
    setBusy(true);
    try {
      const { sale } = await checkout({
        saleId: uuid(),
        lines: state.lines.map((l, i) => ({
          productId: l.productId,
          unit: l.unit,
          qtyMilli: l.qtyMilli,
          unitPriceCents: l.unitPriceCents,
          lineDiscountCents: totals.lines[i].lineDiscountCents,
        })),
        billDiscountCents: totals.billDiscountCents,
        paymentMethod: method,
        cashReceivedCents,
      });
      const receipt = buildReceipt(receiptShop, sale);
      state.clear();
      setPaying(false);
      setDone(receipt);
      toast.success(t("pos.saleDone"));
      if (getPrintSettings().autoPrint) setTimeout(() => void printReceipt(receipt, fontFamily).catch(() => undefined), 150);
    } catch (err) {
      toast.error(err instanceof CheckoutError ? err.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  const totals = cartTotals(cart);

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:flex-row">
      <section className="flex min-h-0 flex-1 flex-col bg-slate-50 pt-3">
        <div className="relative px-3 pb-2">
          <Search className="pointer-events-none absolute left-6 top-3.5 h-5 w-5 text-slate-400" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), onSearchEnter())}
            placeholder={t("pos.searchPlaceholder")}
            className="h-12 pl-10 text-base"
            autoFocus
            autoComplete="off"
            enterKeyHint="search"
            aria-label={t("pos.searchPlaceholder")}
          />
        </div>
        {allProducts === undefined ? (
          <p className="p-6 text-center text-slate-500">{t("common.loading")}</p>
        ) : (
          <ProductGrid
            products={visible}
            categories={categories ?? []}
            activeCategory={query ? "" : category}
            onCategory={(c) => { setCategory(c); setQuery(""); }}
            onPick={pick}
          />
        )}
      </section>

      <aside className="h-[45vh] border-t border-slate-200 lg:h-auto lg:w-[26rem] lg:border-l lg:border-t-0">
        <CartPanel onPay={() => setPaying(true)} />
      </aside>

      <PaymentDialog open={paying} totalCents={totals.totalCents} busy={busy} onClose={() => setPaying(false)} onComplete={complete} />

      <Dialog
        open={!!weighing}
        onOpenChange={(o) => !o && setWeighing(null)}
        title={weighing ? pickName(weighing.nameEn, weighing.nameSi) : ""}
        description={t("pos.weightHint")}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!weighing) return;
            const q = parseQtyInput(weightText, weighing.unit);
            if (q == null) return toast.error(t("pos.enterQty"));
            useCart.getState().add(weighing, q);
            setWeighing(null);
            setQuery("");
            focusSearch();
          }}
        >
          <Field label={`${t("pos.enterQty")} (${weighing ? t(`units.${weighing.unit}`) : ""})`}>
            <Input value={weightText} onChange={(e) => setWeightText(e.target.value)} inputMode="decimal" autoFocus className="h-14 text-2xl" placeholder="0.500" />
          </Field>
          <div className="grid grid-cols-4 gap-2">
            {["0.25", "0.5", "1", "2"].map((v) => (
              <Button key={v} type="button" variant="secondary" onClick={() => setWeightText(v)}>{v}</Button>
            ))}
          </div>
          <Button type="submit" size="lg" className="w-full">{t("common.add")}</Button>
        </form>
      </Dialog>

      <Dialog open={!!done} onOpenChange={(o) => { if (!o) { setDone(null); focusSearch(); } }} title={t("pos.saleDone")} className="max-w-md">
        {done && (
          <div className="space-y-4">
            <div className="max-h-[50vh] overflow-y-auto rounded-lg bg-slate-100 p-3">
              <ReceiptView data={done} id="receipt-print-source" className="shadow" />
            </div>
            <ReceiptActions data={done} />
            <Button size="lg" variant="dark" className="w-full" onClick={() => { setDone(null); focusSearch(); }}>
              {t("pos.newBill")}
            </Button>
          </div>
        )}
      </Dialog>
    </div>
  );
}
