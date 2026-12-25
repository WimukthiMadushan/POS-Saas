"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeft, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, Td, Th } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { useShop } from "@/components/shop-context";
import { ReceiptActions } from "@/components/receipt/receipt-actions";
import { ReceiptView } from "@/components/receipt/receipt-view";
import { StatusBadge } from "@/components/bills/bills-list";
import { refundSale } from "@/lib/db/sales";
import { db } from "@/lib/db/schema";
import { useI18n } from "@/lib/i18n/client";
import { formatQty } from "@/lib/money";
import { parseQtyInput } from "@/lib/pos/cart";
import { buildReceipt } from "@/lib/receipt";
import { formatBillNumber } from "@/lib/utils";

export function BillDetail() {
  const { t, pickName } = useI18n();
  const { receiptShop } = useShop();
  const id = useSearchParams().get("id") ?? "";
  const sale = useLiveQuery(() => (id ? db.sales.get(id) : undefined), [id]);
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  if (sale === undefined) return <p className="p-8 text-center text-slate-500">{id ? t("common.loading") : t("bills.empty")}</p>;
  if (!sale) return <p className="p-8 text-center text-slate-500">{t("bills.empty")}</p>;

  const receipt = buildReceipt(receiptShop, sale);

  async function refund(all: boolean) {
    if (!sale) return;
    let request: { saleItemId: string; qtyMilli: number }[] | "ALL" = "ALL";
    if (!all) {
      request = sale.items
        .map((i) => ({ saleItemId: i.id, qtyMilli: qty[i.id] ? parseQtyInput(qty[i.id], i.unit) : null }))
        .filter((x): x is { saleItemId: string; qtyMilli: number } => !!x.qtyMilli);
      if (request.length === 0) return toast.error(t("pos.enterQty"));
    }
    if (!confirm(t("bills.refundConfirm"))) return;
    setBusy(true);
    try {
      await refundSale(sale.id, request);
      setOpen(false);
      setQty({});
      toast.success(t("bills.refundDone"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-4 p-4 lg:grid-cols-[1fr_auto]">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" asChild><Link href="/bills" aria-label={t("common.back")}><ArrowLeft className="h-5 w-5" /></Link></Button>
          <h1 className="text-xl font-bold">{t("bills.billNo")} {formatBillNumber(sale.billNumber)}</h1>
          <StatusBadge sale={sale} />
        </div>
        <ReceiptActions data={receipt} />
        {sale.status !== "REFUNDED" && (
          <Button variant="danger" onClick={() => setOpen(true)}>
            <RotateCcw className="h-4 w-4" /> {t("bills.refund")}
          </Button>
        )}
        {sale.note && <p className="text-sm text-slate-600">{sale.note}</p>}
      </div>
      <Card className="bg-slate-100">
        <CardBody>
          <ReceiptView data={receipt} id="receipt-print-source" className="shadow" />
        </CardBody>
      </Card>

      <Dialog open={open} onOpenChange={setOpen} title={t("bills.refund")} className="max-w-xl">
        <div className="space-y-4">
          <Table>
            <thead>
              <tr><Th>{t("receipt.item")}</Th><Th className="text-right">{t("pos.qty")}</Th><Th>{t("bills.refundQty")}</Th></tr>
            </thead>
            <tbody>
              {sale.items.map((i) => {
                const remaining = i.qtyMilli - i.refundedQtyMilli;
                return (
                  <tr key={i.id}>
                    <Td>{pickName(i.nameEn, i.nameSi)}</Td>
                    <Td className="text-right tabular-nums">{formatQty(remaining)} / {formatQty(i.qtyMilli)}</Td>
                    <Td>
                      <Input
                        value={qty[i.id] ?? ""}
                        onChange={(e) => setQty((q) => ({ ...q, [i.id]: e.target.value }))}
                        disabled={remaining <= 0}
                        inputMode="decimal"
                        placeholder="0"
                        className="h-8 w-24"
                      />
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => refund(false)} disabled={busy}>{t("bills.refundSelected")}</Button>
            <Button variant="danger" onClick={() => refund(true)} disabled={busy}>{t("bills.refundAll")}</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
