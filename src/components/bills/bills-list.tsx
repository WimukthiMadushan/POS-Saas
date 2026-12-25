"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, Td, Th } from "@/components/ui/table";
import { useShop } from "@/components/shop-context";
import { dayRange } from "@/lib/dates";
import { db, type Sale } from "@/lib/db/schema";
import { useI18n } from "@/lib/i18n/client";
import { formatMoney } from "@/lib/money";
import { formatDateTime } from "@/lib/receipt";
import { formatBillNumber } from "@/lib/utils";

export function StatusBadge({ sale }: { sale: Pick<Sale, "status" | "refundedCents"> }) {
  const { t } = useI18n();
  if (sale.status === "REFUNDED") return <Badge color="red">{t("bills.refunded")}</Badge>;
  if (sale.refundedCents > 0) return <Badge color="amber">{t("bills.partRefunded")}</Badge>;
  return <Badge color="green">{t("bills.completed")}</Badge>;
}

const PAGE = 50;

export function BillsList() {
  const { t } = useI18n();
  const { shop } = useShop();
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [applied, setApplied] = useState({ q: "", from: "", to: "" });
  const [limit, setLimit] = useState(PAGE);

  const result = useLiveQuery(async () => {
    const billNo = Number(applied.q.replace(/[^0-9]/g, ""));
    if (applied.q && billNo) {
      const s = await db.sales.where("billNumber").equals(billNo).first();
      return { sales: s ? [s] : [], more: false };
    }
    let coll = db.sales.orderBy("createdAt").reverse();
    if (applied.from && applied.to) {
      const { start, end } = dayRange(applied.from, applied.to, shop.timezone);
      coll = db.sales.where("createdAt").between(start.getTime(), end.getTime(), true, false).reverse();
    }
    const rows = await coll.limit(limit + 1).toArray();
    return { sales: rows.slice(0, limit), more: rows.length > limit };
  }, [applied, limit, shop.timezone]);

  const sales = result?.sales ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <h1 className="text-xl font-bold">{t("bills.title")}</h1>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setLimit(PAGE);
          setApplied({ q, from: from && to && from <= to ? from : "", to: from && to && from <= to ? to : "" });
        }}
      >
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("bills.searchPlaceholder")} className="w-40" inputMode="numeric" />
        <label className="text-sm">{t("common.from")}<Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-sm">{t("common.to")}<Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <Button type="submit">{t("common.search")}</Button>
      </form>
      <Card>
        {sales.length === 0 ? (
          <p className="p-8 text-center text-slate-500">{result === undefined ? t("common.loading") : t("bills.empty")}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>{t("bills.billNo")}</Th>
                <Th>{t("bills.date")}</Th>
                <Th className="hidden sm:table-cell">{t("bills.items")}</Th>
                <Th className="hidden sm:table-cell">{t("bills.payment")}</Th>
                <Th className="text-right">{t("common.total")}</Th>
                <Th>{t("bills.status")}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <Td className="font-mono">{formatBillNumber(s.billNumber)}</Td>
                  <Td className="whitespace-nowrap">{formatDateTime(s.createdAt, shop.timezone)}</Td>
                  <Td className="hidden sm:table-cell">{s.items.length}</Td>
                  <Td className="hidden sm:table-cell">{s.paymentMethod}</Td>
                  <Td className="text-right font-medium tabular-nums">{formatMoney(s.totalCents)}</Td>
                  <Td><StatusBadge sale={s} /></Td>
                  <Td className="text-right">
                    <Button size="sm" variant="ghost" asChild><Link href={`/bills/view/?id=${encodeURIComponent(s.id)}`}>{t("bills.view")}</Link></Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {result?.more && (
        <div className="text-center">
          <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)}>{t("bills.loadMore")}</Button>
        </div>
      )}
    </div>
  );
}
