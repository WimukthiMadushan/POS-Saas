"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, Td, Th } from "@/components/ui/table";
import { useShop } from "@/components/shop-context";
import { addDays, zonedToday } from "@/lib/dates";
import { exportSalesCsv } from "@/lib/db/export";
import { buildReport } from "@/lib/db/reports";
import { downloadText } from "@/lib/download";
import { useI18n } from "@/lib/i18n/client";
import { formatMoney, formatQty } from "@/lib/money";
import { cn } from "@/lib/utils";

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <Card>
      <CardBody>
        <div className="text-sm text-slate-500">{label}</div>
        <div className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "good" && "text-green-700", tone === "bad" && "text-red-700")}>{value}</div>
      </CardBody>
    </Card>
  );
}

export function ReportsView() {
  const { t, pickName } = useI18n();
  const { shop } = useShop();
  const today = zonedToday(shop.timezone);
  const [range, setRange] = useState({ from: today, to: today });
  const [draft, setDraft] = useState(range);

  const presets = [
    { label: t("reports.today"), from: today, to: today },
    { label: t("reports.yesterday"), from: addDays(today, -1), to: addDays(today, -1) },
    { label: t("reports.last7"), from: addDays(today, -6), to: today },
    { label: t("reports.thisMonth"), from: `${today.slice(0, 8)}01`, to: today },
  ];

  const data = useLiveQuery(() => buildReport(range.from, range.to, shop.timezone), [range, shop.timezone]);
  const money = (c: number) => `${shop.currency} ${formatMoney(c)}`;

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex flex-wrap items-end gap-2">
        <h1 className="mr-auto text-xl font-bold">{t("reports.title")}</h1>
        {presets.map((p) => (
          <Button
            key={p.label}
            size="sm"
            variant={range.from === p.from && range.to === p.to ? "dark" : "secondary"}
            onClick={() => { setRange({ from: p.from, to: p.to }); setDraft({ from: p.from, to: p.to }); }}
          >
            {p.label}
          </Button>
        ))}
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.from && draft.to && draft.from <= draft.to) setRange(draft); }}>
        <label className="text-sm">{t("common.from")}<Input type="date" value={draft.from} max={today} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} /></label>
        <label className="text-sm">{t("common.to")}<Input type="date" value={draft.to} max={today} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} /></label>
        <Button type="submit" variant="secondary">{t("common.apply")}</Button>
        <Button
          variant="ghost"
          className="ml-auto"
          onClick={async () => downloadText(`sales-${range.from}-to-${range.to}.csv`, await exportSalesCsv(range.from, range.to, shop.timezone))}
        >
          <Download className="h-4 w-4" /> {t("common.export")}
        </Button>
      </form>

      {!data ? (
        <p className="p-8 text-center text-slate-500">{t("common.loading")}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={t("reports.sales")} value={money(data.netCents)} />
            <Stat label={t("reports.profit")} value={money(data.profitCents)} tone={data.profitCents >= 0 ? "good" : "bad"} />
            <Stat label={t("reports.bills")} value={String(data.bills)} />
            <Stat label={t("reports.avgBill")} value={money(data.avgBillCents)} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={t("reports.cost")} value={money(data.costCents)} />
            <Stat label={t("reports.refunds")} value={money(data.refundsCents)} />
            {data.byPayment.map((p) => (
              <Stat key={p.method} label={`${p.method} (${p.bills})`} value={money(p.amountCents)} />
            ))}
          </div>

          {data.bills === 0 && <p className="rounded-lg bg-white p-6 text-center text-slate-500">{t("reports.noData")}</p>}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>{t("reports.topItems")}</CardTitle></CardHeader>
              <Table>
                <thead><tr><Th>{t("receipt.item")}</Th><Th className="text-right">{t("reports.qtySold")}</Th><Th className="text-right">{t("reports.revenue")}</Th></tr></thead>
                <tbody>
                  {data.topItems.map((i) => (
                    <tr key={i.key}>
                      <Td>{pickName(i.nameEn, i.nameSi)}</Td>
                      <Td className="text-right tabular-nums">{formatQty(i.qtyMilli)} {t(`units.${i.unit}`)}</Td>
                      <Td className="text-right tabular-nums">{formatMoney(i.revenueCents)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
            <Card>
              <CardHeader><CardTitle>{t("reports.daily")}</CardTitle></CardHeader>
              <Table>
                <thead><tr><Th>{t("bills.date")}</Th><Th className="text-right">{t("reports.bills")}</Th><Th className="text-right">{t("reports.sales")}</Th><Th className="text-right">{t("reports.profit")}</Th></tr></thead>
                <tbody>
                  {data.daily.map((d) => (
                    <tr key={d.day}>
                      <Td>{d.day}</Td>
                      <Td className="text-right">{d.bills}</Td>
                      <Td className="text-right tabular-nums">{formatMoney(d.amountCents)}</Td>
                      <Td className="text-right tabular-nums">{formatMoney(d.profitCents)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          </div>

          {data.lowStock.length > 0 && (
            <Card>
              <CardHeader><CardTitle>{t("reports.lowStock")}</CardTitle></CardHeader>
              <Table>
                <tbody>
                  {data.lowStock.map((p) => (
                    <tr key={p.id}>
                      <Td>{pickName(p.nameEn, p.nameSi)}</Td>
                      <Td className={cn("text-right tabular-nums", p.stockMilli <= 0 ? "text-red-600" : "text-amber-600")}>
                        {formatQty(p.stockMilli)} {t(`units.${p.unit}`)}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
