/**
 * Receipt view-model shared by the HTML receipt, the canvas (raster) renderer
 * and the text share. Independent of React and of the database.
 */
import en from "@/lib/i18n/en.json";
import si from "@/lib/i18n/si.json";
import { formatMoney, formatQty } from "@/lib/money";
import { formatBillNumber } from "@/lib/utils";
import type { PaperWidth, ReceiptLang } from "@/lib/db/schema";
import type { Payment, Unit } from "@/lib/pos/checkout";

export type { PaperWidth, ReceiptLang };

export interface ReceiptLine {
  name: string;
  nameAlt?: string;
  qty: string;
  unit: string;
  unitPrice: string;
  discount?: string;
  total: string;
}

export interface ReceiptData {
  lang: ReceiptLang;
  paperWidth: PaperWidth;
  shopName: string;
  address?: string | null;
  phone?: string | null;
  logoUrl?: string | null;
  billLabel: string;
  dateLabel: string;
  date: string;
  lines: ReceiptLine[];
  totals: { label: string; value: string; strong?: boolean }[];
  footer: string[];
  labels: { item: string; qty: string; amount: string };
}

/** Label in the receipt language; "both" shows "English / සිංහල". */
function label(key: keyof typeof en.receipt, lang: ReceiptLang): string {
  if (lang === "en") return en.receipt[key];
  if (lang === "si") return si.receipt[key];
  return `${en.receipt[key]} / ${si.receipt[key]}`;
}

function unitLabel(u: Unit, lang: ReceiptLang): string {
  return lang === "si" ? si.units[u] : en.units[u];
}

const PAYMENT_LABEL: Record<Payment, { en: string; si: string }> = {
  CASH: { en: "Cash", si: "මුදල්" },
  CARD: { en: "Card", si: "කාඩ්පත" },
  QR: { en: "QR", si: "QR" },
};

/** Any bill-shaped object (a stored Sale satisfies this). */
export interface ReceiptSaleInput {
  billNumber: number | null;
  createdAt: number;
  paymentMethod: Payment;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  refundedCents?: number;
  cashReceivedCents: number | null;
  changeCents: number | null;
  items: { nameEn: string; nameSi: string | null; unit: Unit; qtyMilli: number; unitPriceCents: number; lineDiscountCents: number; lineTotalCents: number }[];
}

export interface ReceiptShop {
  name: string;
  address: string | null;
  phone: string | null;
  /** Resolved image URL (object URL of the receipt logo), if any. */
  logoUrl?: string | null;
  footerEn: string | null;
  footerSi: string | null;
  receiptLang: ReceiptLang;
  paperWidth: PaperWidth;
  timezone: string;
}

export function buildReceipt(
  shop: ReceiptShop,
  sale: ReceiptSaleInput,
  overrides: { lang?: ReceiptLang; paperWidth?: PaperWidth } = {},
): ReceiptData {
  const lang = overrides.lang ?? shop.receiptLang;
  const paperWidth = overrides.paperWidth ?? shop.paperWidth;
  const pick = (enName: string, siName: string | null) => (lang === "si" && siName ? siName : enName);

  const lines: ReceiptLine[] = sale.items.map((i) => {
    const discount = i.lineDiscountCents;
    return {
      name: pick(i.nameEn, i.nameSi),
      nameAlt: lang === "both" && i.nameSi ? i.nameSi : undefined,
      qty: formatQty(i.qtyMilli),
      unit: unitLabel(i.unit, lang),
      unitPrice: formatMoney(i.unitPriceCents),
      discount: discount > 0 ? `-${formatMoney(discount)}` : undefined,
      total: formatMoney(i.lineTotalCents),
    };
  });

  const totals: ReceiptData["totals"] = [{ label: label("subtotal", lang), value: formatMoney(sale.subtotalCents) }];
  const discount = sale.discountCents;
  if (discount > 0) totals.push({ label: label("discount", lang), value: `-${formatMoney(discount)}` });
  totals.push({ label: label("total", lang), value: formatMoney(sale.totalCents), strong: true });
  const pm = PAYMENT_LABEL[sale.paymentMethod];
  totals.push({ label: label("paid", lang), value: lang === "si" ? pm.si : lang === "both" ? `${pm.en} / ${pm.si}` : pm.en });
  if (sale.paymentMethod === "CASH" && sale.cashReceivedCents != null) {
    totals.push({ label: label("cash", lang), value: formatMoney(sale.cashReceivedCents) });
    totals.push({ label: label("change", lang), value: formatMoney(sale.changeCents ?? 0) });
  }
  if (sale.refundedCents && sale.refundedCents > 0) {
    totals.push({ label: label("refunded", lang), value: `-${formatMoney(sale.refundedCents)}` });
  }

  const footer: string[] = [];
  if (lang !== "si" && shop.footerEn) footer.push(shop.footerEn);
  if (lang !== "en" && shop.footerSi) footer.push(shop.footerSi);
  if (footer.length === 0) footer.push(label("thanks", lang));

  return {
    lang,
    paperWidth,
    shopName: shop.name,
    address: shop.address,
    phone: shop.phone,
    logoUrl: shop.logoUrl ?? null,
    billLabel: `${label("bill", lang)} ${formatBillNumber(sale.billNumber)}`,
    dateLabel: label("date", lang),
    date: formatDateTime(sale.createdAt, shop.timezone),
    lines,
    totals,
    footer,
    labels: { item: label("item", lang), qty: label("qty", lang), amount: label("amount", lang) },
  };
}

export function formatDateTime(when: number | string, timeZone = "Asia/Colombo"): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(when));
  } catch {
    return new Date(when).toLocaleString();
  }
}

/** Plain-text receipt (WhatsApp text share / ESC-POS text fallback for English). */
export function receiptToText(r: ReceiptData, width = 32): string {
  const pad = (l: string, rgt: string) => {
    const space = Math.max(1, width - [...l].length - [...rgt].length);
    return l + " ".repeat(space) + rgt;
  };
  const center = (s: string) => " ".repeat(Math.max(0, Math.floor((width - [...s].length) / 2))) + s;
  const out = [center(r.shopName)];
  if (r.address) out.push(center(r.address));
  if (r.phone) out.push(center(r.phone));
  out.push("-".repeat(width), r.billLabel, `${r.dateLabel}: ${r.date}`, "-".repeat(width));
  for (const l of r.lines) {
    out.push(l.name);
    if (l.nameAlt) out.push(l.nameAlt);
    out.push(pad(`  ${l.qty} ${l.unit} x ${l.unitPrice}`, l.total));
    if (l.discount) out.push(pad("  ", l.discount));
  }
  out.push("-".repeat(width));
  for (const t of r.totals) out.push(pad(t.label, t.value));
  out.push("-".repeat(width), ...r.footer.map(center));
  return out.join("\n");
}
