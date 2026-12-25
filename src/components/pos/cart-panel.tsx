"use client";

import { Minus, Pause, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/client";
import { centsToDecimal, formatMoney, formatQty, toCents } from "@/lib/money";
import { cartTotals, parseQtyInput, type CartLine } from "@/lib/pos/cart";
import { isFractionalUnit } from "@/lib/pos/checkout";
import { useCart } from "@/stores/cart-store";
import { cn } from "@/lib/utils";

function parseMoneyInput(raw: string): number | null {
  try {
    const c = toCents(raw.trim() || "0");
    return c >= 0 ? c : null;
  } catch {
    return null;
  }
}

function LineEditor({ line, onClose }: { line: CartLine; onClose: () => void }) {
  const { t, pickName } = useI18n();
  const { setQty, setPrice, setLineDiscount, remove } = useCart();
  const [qty, setQtyText] = useState(formatQty(line.qtyMilli));
  const [price, setPriceText] = useState(centsToDecimal(line.unitPriceCents));
  const [disc, setDisc] = useState(line.lineDiscountCents ? centsToDecimal(line.lineDiscountCents) : "");
  const [error, setError] = useState<string | null>(null);

  const save = () => {
    const q = parseQtyInput(qty, line.unit);
    const p = parseMoneyInput(price);
    const d = parseMoneyInput(disc);
    if (q == null || p == null || d == null) {
      setError(t("common.error"));
      return;
    }
    setQty(line.lineId, q);
    setPrice(line.lineId, p);
    setLineDiscount(line.lineId, d);
    onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={pickName(line.nameEn, line.nameSi)}
      footer={
        <>
          <Button variant="danger" onClick={() => { remove(line.lineId); onClose(); }} className="mr-auto">
            <Trash2 className="h-4 w-4" /> {t("common.delete")}
          </Button>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button onClick={save}>{t("common.save")}</Button>
        </>
      }
    >
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label={`${t("pos.qty")} (${t(`units.${line.unit}`)})`} hint={isFractionalUnit(line.unit) ? t("pos.weightHint") : undefined}>
          <Input value={qty} onChange={(e) => setQtyText(e.target.value)} inputMode="decimal" autoFocus className="h-12 text-lg" />
        </Field>
        <Field label={t("pos.price")}>
          <Input value={price} onChange={(e) => setPriceText(e.target.value)} inputMode="decimal" />
        </Field>
        <Field label={t("pos.itemDiscount")}>
          <Input value={disc} onChange={(e) => setDisc(e.target.value)} inputMode="decimal" placeholder="0.00" />
        </Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

export function CartPanel({ onPay, disabled }: { onPay: () => void; disabled?: boolean }) {
  const { t, pickName } = useI18n();
  const cart = useCart();
  const totals = cartTotals(cart);
  const [editing, setEditing] = useState<CartLine | null>(null);
  const [heldOpen, setHeldOpen] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  const [discText, setDiscText] = useState("");

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
        <h2 className="font-semibold">{t("pos.cart")}</h2>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setHeldOpen(true)}>
            {t("pos.held")} {cart.held.length > 0 && <span className="rounded-full bg-amber-500 px-1.5 text-xs text-white">{cart.held.length}</span>}
          </Button>
          {cart.lines.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => confirm(t("pos.clearConfirm")) && cart.clear()} aria-label={t("pos.clear")}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {cart.lines.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500">{t("pos.emptyCart")}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {totals.lines.map((l, idx) => {
              const line = cart.lines[idx];
              return (
                <li key={line.lineId} className="flex items-center gap-2 px-3 py-2">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(line)}>
                    <div className="truncate font-medium">{pickName(line.nameEn, line.nameSi)}</div>
                    <div className="text-xs text-slate-500">
                      {formatQty(line.qtyMilli)} {t(`units.${line.unit}`)} × {formatMoney(line.unitPriceCents)}
                      {l.lineDiscountCents > 0 && <span className="text-red-600"> −{formatMoney(l.lineDiscountCents)}</span>}
                    </div>
                  </button>
                  <div className="flex items-center gap-1">
                    <button className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 hover:bg-slate-100" onClick={() => cart.step(line.lineId, -1)} aria-label="-">
                      <Minus className="h-4 w-4" />
                    </button>
                    <button className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 hover:bg-slate-100" onClick={() => cart.step(line.lineId, 1)} aria-label="+">
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="w-20 text-right font-semibold tabular-nums">{formatMoney(l.lineTotalCents)}</div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-1 border-t border-slate-200 px-3 py-2 text-sm">
        <div className="flex justify-between">
          <span>{t("pos.subtotal")}</span>
          <span className="tabular-nums">{formatMoney(totals.subtotalCents)}</span>
        </div>
        <button
          className="flex w-full justify-between text-left text-slate-600 hover:text-slate-900"
          onClick={() => { setDiscText(cart.billDiscountCents ? centsToDecimal(cart.billDiscountCents) : ""); setDiscOpen(true); }}
        >
          <span className="underline decoration-dotted">{t("pos.discount")}</span>
          <span className="tabular-nums">{totals.discountCents ? `−${formatMoney(totals.discountCents)}` : "0.00"}</span>
        </button>
        <div className="flex items-baseline justify-between pt-1">
          <span className="text-base font-semibold">{t("common.total")}</span>
          <span className="text-3xl font-bold tabular-nums">{formatMoney(totals.totalCents)}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 p-3 pt-0">
        <Button variant="secondary" size="xl" onClick={() => cart.hold()} disabled={cart.lines.length === 0}>
          <Pause className="h-5 w-5" /> {t("pos.hold")}
        </Button>
        <Button size="xl" className="col-span-2" onClick={onPay} disabled={cart.lines.length === 0 || disabled}>
          {t("pos.pay")} {formatMoney(totals.totalCents)}
        </Button>
      </div>

      {editing && <LineEditor line={editing} onClose={() => setEditing(null)} />}

      <Dialog open={heldOpen} onOpenChange={setHeldOpen} title={t("pos.held")}>
        {cart.held.length === 0 ? (
          <p className="text-sm text-slate-500">{t("pos.noHeld")}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {cart.held.map((h) => {
              const ht = cartTotals(h);
              return (
                <li key={h.id} className="flex items-center gap-2 py-2">
                  <div className="flex-1">
                    <div className="font-medium">{h.label} · {h.lines.length} {t("bills.items")}</div>
                    <div className="text-xs text-slate-500">{new Date(h.heldAt).toLocaleTimeString()} · {formatMoney(ht.totalCents)}</div>
                  </div>
                  <Button size="sm" onClick={() => { cart.resume(h.id); setHeldOpen(false); }}>{t("pos.resume")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => cart.discardHeld(h.id)} aria-label={t("common.delete")}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </Dialog>

      <Dialog
        open={discOpen}
        onOpenChange={setDiscOpen}
        title={t("pos.billDiscount")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDiscOpen(false)}>{t("common.cancel")}</Button>
            <Button
              onClick={() => {
                const s = discText.trim();
                let cents: number | null;
                if (s.endsWith("%")) {
                  const pct = Number(s.slice(0, -1));
                  cents = Number.isFinite(pct) && pct >= 0 && pct <= 100 ? Math.round(((totals.subtotalCents - totals.lineDiscountCents) * pct) / 100) : null;
                } else cents = parseMoneyInput(s);
                if (cents == null) return;
                cart.setBillDiscount(cents);
                setDiscOpen(false);
              }}
            >
              {t("common.apply")}
            </Button>
          </>
        }
      >
        <Input value={discText} onChange={(e) => setDiscText(e.target.value)} placeholder="100.00 or 5%" inputMode="decimal" autoFocus className={cn("h-12 text-lg")} />
      </Dialog>
    </div>
  );
}
