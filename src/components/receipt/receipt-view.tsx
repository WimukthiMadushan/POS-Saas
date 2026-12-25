/* eslint-disable @next/next/no-img-element */
import type { ReceiptData } from "@/lib/receipt";
import { cn } from "@/lib/utils";

/** HTML receipt: used on screen, for browser printing (@media print) and as preview. */
export function ReceiptView({ data, id, className }: { data: ReceiptData; id?: string; className?: string }) {
  return (
    <div id={id} className={cn("receipt mx-auto", `receipt-${data.paperWidth}`, className)}>
      <div className="text-center">
        {data.logoUrl && <img src={data.logoUrl} alt="" className="mx-auto mb-1 max-h-16 object-contain" />}
        <div className="text-base font-bold">{data.shopName}</div>
        {data.address && <div>{data.address}</div>}
        {data.phone && <div>{data.phone}</div>}
      </div>
      <hr />
      <div className="font-bold">{data.billLabel}</div>
      <div>
        {data.dateLabel}: {data.date}
      </div>
      <hr />
      <div className="flex justify-between text-[11px] font-bold">
        <span>{data.labels.item}</span>
        <span>{data.labels.amount}</span>
      </div>
      {data.lines.map((l, i) => (
        <div key={i} className="py-0.5">
          <div className="font-semibold">{l.name}</div>
          {l.nameAlt && <div>{l.nameAlt}</div>}
          <div className="flex justify-between">
            <span>
              &nbsp;&nbsp;{l.qty} {l.unit} x {l.unitPrice}
            </span>
            <span>{l.total}</span>
          </div>
          {l.discount && <div className="text-right">{l.discount}</div>}
        </div>
      ))}
      <hr />
      {data.totals.map((t, i) => (
        <div key={i} className={cn("flex justify-between gap-2", t.strong && "text-base font-bold")}>
          <span>{t.label}</span>
          <span className="whitespace-nowrap">{t.value}</span>
        </div>
      ))}
      <hr />
      {data.footer.map((f, i) => (
        <div key={i} className="text-center">
          {f}
        </div>
      ))}
    </div>
  );
}
