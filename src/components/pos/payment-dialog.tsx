"use client";

import { Banknote, CreditCard, QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/client";
import { centsToDecimal, formatMoney, toCents } from "@/lib/money";
import { cashSuggestions, type Payment } from "@/lib/pos/checkout";
import { cn } from "@/lib/utils";

export function PaymentDialog({
  open,
  totalCents,
  busy,
  onClose,
  onComplete,
}: {
  open: boolean;
  totalCents: number;
  busy: boolean;
  onClose: () => void;
  onComplete: (method: Payment, cashReceivedCents: number | null) => void;
}) {
  const { t } = useI18n();
  const [method, setMethod] = useState<Payment>("CASH");
  const [cash, setCash] = useState("");

  useEffect(() => {
    if (open) {
      setMethod("CASH");
      setCash("");
    }
  }, [open]);

  let cashCents: number | null = null;
  try {
    cashCents = cash.trim() ? toCents(cash) : null;
  } catch {
    cashCents = null;
  }
  const received = cashCents ?? totalCents;
  const change = received - totalCents;
  const insufficient = method === "CASH" && received < totalCents;

  const methods: { m: Payment; label: string; icon: typeof Banknote }[] = [
    { m: "CASH", label: t("pos.cash"), icon: Banknote },
    { m: "CARD", label: t("pos.card"), icon: CreditCard },
    { m: "QR", label: t("pos.qr"), icon: QrCode },
  ];

  const submit = () => {
    if (insufficient || busy) return;
    onComplete(method, method === "CASH" ? received : null);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()} title={`${t("common.total")}: ${formatMoney(totalCents)}`}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="grid grid-cols-3 gap-2">
          {methods.map(({ m, label, icon: Icon }) => (
            <button
              type="button"
              key={m}
              onClick={() => setMethod(m)}
              className={cn(
                "flex h-16 flex-col items-center justify-center rounded-xl border-2 text-sm font-medium",
                method === m ? "border-brand-600 bg-brand-50 text-brand-700" : "border-slate-200 hover:bg-slate-50",
              )}
            >
              <Icon className="h-5 w-5" />
              {label}
            </button>
          ))}
        </div>

        {method === "CASH" && (
          <>
            <div>
              <label className="mb-1 block text-sm font-medium">{t("pos.cashReceived")}</label>
              <Input
                value={cash}
                onChange={(e) => setCash(e.target.value)}
                inputMode="decimal"
                autoFocus
                placeholder={formatMoney(totalCents)}
                className="h-14 text-2xl font-semibold"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {cashSuggestions(totalCents).map((c) => (
                <Button type="button" key={c} variant="secondary" onClick={() => setCash(centsToDecimal(c))}>
                  {formatMoney(c)}
                </Button>
              ))}
            </div>
            <div className={cn("rounded-xl p-4 text-center", insufficient ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800")}>
              <div className="text-sm">{insufficient ? t("pos.insufficientCash") : t("pos.change")}</div>
              <div className="text-4xl font-bold tabular-nums">{formatMoney(Math.abs(change))}</div>
            </div>
          </>
        )}

        <Button type="submit" size="xl" className="w-full" disabled={insufficient || busy}>
          {busy ? t("common.saving") : t("pos.complete")}
        </Button>
      </form>
    </Dialog>
  );
}
