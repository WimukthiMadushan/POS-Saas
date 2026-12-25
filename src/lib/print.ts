"use client";
/**
 * Device-level printing helpers (settings live in localStorage because they
 * describe *this* counter PC/tablet, not the whole shop).
 */
import { receiptToText, type PaperWidth, type ReceiptData } from "@/lib/receipt";
import { renderReceiptPng } from "@/lib/receipt-canvas";

export type PrintMode = "html" | "raster";

export interface DevicePrintSettings {
  mode: PrintMode;
  autoPrint: boolean;
}

const KEY = "kade-pos-print";

export function getPrintSettings(): DevicePrintSettings {
  const fallback: DevicePrintSettings = { mode: "raster", autoPrint: true };
  if (typeof localStorage === "undefined") return fallback;
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<DevicePrintSettings>) };
  } catch {
    return fallback;
  }
}

export function setPrintSettings(s: DevicePrintSettings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

function setPageSize(paper: PaperWidth) {
  let el = document.getElementById("print-page-size") as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = "print-page-size";
    document.head.appendChild(el);
  }
  el.textContent =
    paper === "a4"
      ? "@page { size: A4; margin: 12mm; }"
      : `@page { size: ${paper === "58mm" ? "58mm" : "80mm"} auto; margin: 0; }`;
}

/** window.print() is synchronous in all major browsers: it returns once the dialog closes. */
function printWithClass() {
  document.body.classList.add("printing-receipt");
  try {
    window.print();
  } finally {
    document.body.classList.remove("printing-receipt");
  }
}

function printRoot(): HTMLElement {
  let root = document.getElementById("print-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "print-root";
    document.body.appendChild(root);
  }
  return root;
}

/** Print the DOM node `#receipt-print-source` (HTML receipt) with paper-sized @page. */
export function printHtml(paper: PaperWidth, sourceId = "receipt-print-source") {
  const src = document.getElementById(sourceId);
  if (!src) return;
  setPageSize(paper);
  const root = printRoot();
  root.innerHTML = "";
  root.appendChild(src.cloneNode(true));
  printWithClass();
  root.innerHTML = "";
}

/** Print a raster PNG through the browser dialog. */
export async function printImage(blob: Blob, paper: PaperWidth) {
  setPageSize(paper);
  const url = URL.createObjectURL(blob);
  const root = printRoot();
  root.innerHTML = "";
  const img = document.createElement("img");
  img.className = `receipt-image receipt-image-${paper}`;
  img.src = url;
  root.appendChild(img);
  await img.decode().catch(() => undefined);
  printWithClass();
  root.innerHTML = "";
  URL.revokeObjectURL(url);
}

/** Print according to device settings: raster image (default) or HTML text. */
export async function printReceipt(r: ReceiptData, fontFamily: string, settings = getPrintSettings()) {
  if (settings.mode === "html" || r.paperWidth === "a4") {
    printHtml(r.paperWidth);
    return;
  }
  const png = await renderReceiptPng(r, { fontFamily });
  await printImage(png, r.paperWidth);
}

/** Share as an image (WhatsApp etc. via the OS share sheet), else fall back to text / download. */
export async function shareReceipt(r: ReceiptData, fontFamily: string): Promise<"shared" | "downloaded" | "whatsapp"> {
  const png = await renderReceiptPng({ ...r, paperWidth: r.paperWidth === "a4" ? "80mm" : r.paperWidth }, { fontFamily, scale: 2, monochrome: false });
  const file = new File([png], `receipt-${Date.now()}.png`, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: r.shopName, text: r.billLabel });
      return "shared";
    } catch {
      /* user cancelled -> fall through */
    }
  }
  if (/Android|iPhone|iPad/i.test(navigator.userAgent)) {
    window.open(`https://wa.me/?text=${encodeURIComponent(receiptToText(r))}`, "_blank", "noopener");
    return "whatsapp";
  }
  const url = URL.createObjectURL(png);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}
