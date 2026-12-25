/**
 * Raster receipt renderer.
 *
 * Cheap ESC/POS thermal printers have no Sinhala glyphs, so printing text
 * gives garbage. Instead we draw the receipt onto a <canvas> with Noto Sans
 * Sinhala (shaped correctly by the browser), threshold it to pure black and
 * white, and print/share it as an image.
 */
import type { PaperWidth, ReceiptData } from "@/lib/receipt";

/** Printable dots at 203 dpi: 58mm paper -> 384 dots, 80mm -> 576 dots. */
export const PAPER_PX: Record<PaperWidth, number> = { "58mm": 384, "80mm": 576, a4: 1000 };

export interface RenderOptions {
  fontFamily: string; // e.g. the next/font family name for Noto Sans Sinhala
  scale?: number; // >1 for crisper share images
  monochrome?: boolean; // threshold to 1-bit black/white (best for thermal)
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth || !current) current = candidate;
    else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export async function renderReceiptCanvas(r: ReceiptData, opts: RenderOptions): Promise<HTMLCanvasElement> {
  const scale = opts.scale ?? 1;
  const width = PAPER_PX[r.paperWidth];
  const pad = r.paperWidth === "58mm" ? 8 : 14;
  const base = r.paperWidth === "58mm" ? 20 : r.paperWidth === "80mm" ? 24 : 28;
  const family = `${opts.fontFamily}, "Noto Sans Sinhala", "Iskoola Pota", sans-serif`;
  const font = (size: number, bold = false) => `${bold ? "700" : "400"} ${size}px ${family}`;

  if (typeof document !== "undefined" && document.fonts) {
    try {
      await Promise.all([document.fonts.load(font(base), "අආ Aa"), document.fonts.load(font(base, true), "අආ Aa")]);
    } catch {
      /* fall back to whatever font is available */
    }
  }

  const logo = r.logoUrl ? await loadImage(r.logoUrl) : null;

  // Draw on a tall scratch canvas, then crop to the used height.
  const scratch = document.createElement("canvas");
  scratch.width = width * scale;
  scratch.height = 6000 * scale;
  const ctx = scratch.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, 6000);
  ctx.fillStyle = "#000";
  ctx.textBaseline = "top";

  let y = pad;
  const inner = width - pad * 2;

  const text = (s: string, size: number, align: "left" | "center" | "right" = "left", bold = false) => {
    ctx.font = font(size, bold);
    const lh = Math.round(size * 1.45);
    for (const line of wrap(ctx, s, inner)) {
      ctx.textAlign = align;
      const x = align === "center" ? width / 2 : align === "right" ? width - pad : pad;
      ctx.fillText(line, x, y);
      y += lh;
    }
  };
  const row = (left: string, right: string, size: number, bold = false) => {
    ctx.font = font(size, bold);
    const lh = Math.round(size * 1.45);
    const rightW = ctx.measureText(right).width;
    const lines = wrap(ctx, left, inner - rightW - 8);
    lines.forEach((line, i) => {
      ctx.textAlign = "left";
      ctx.fillText(line, pad, y);
      if (i === lines.length - 1) {
        ctx.textAlign = "right";
        ctx.fillText(right, width - pad, y);
      }
      y += lh;
    });
  };
  const rule = (dashed = true) => {
    y += 4;
    ctx.save();
    ctx.lineWidth = 2;
    if (dashed) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(pad, y);
    ctx.lineTo(width - pad, y);
    ctx.stroke();
    ctx.restore();
    y += 8;
  };

  if (logo) {
    const maxW = Math.min(inner, 300);
    const maxH = 120;
    const ratio = Math.min(maxW / logo.width, maxH / logo.height, 1);
    const w = logo.width * ratio;
    const h = logo.height * ratio;
    ctx.drawImage(logo, (width - w) / 2, y, w, h);
    y += h + 6;
  }

  text(r.shopName, Math.round(base * 1.35), "center", true);
  if (r.address) text(r.address, base - 2, "center");
  if (r.phone) text(r.phone, base - 2, "center");
  rule();
  text(r.billLabel, base, "left", true);
  text(`${r.dateLabel}: ${r.date}`, base - 2);
  rule();

  for (const l of r.lines) {
    text(l.name, base, "left", true);
    if (l.nameAlt) text(l.nameAlt, base - 2);
    row(`  ${l.qty} ${l.unit} x ${l.unitPrice}`, l.total, base - 2);
    if (l.discount) row("", l.discount, base - 2);
  }
  rule();
  for (const t of r.totals) row(t.label, t.value, t.strong ? Math.round(base * 1.2) : base - 2, !!t.strong);
  rule();
  for (const f of r.footer) text(f, base - 2, "center");
  y += pad * 2; // paper feed margin

  const out = document.createElement("canvas");
  out.width = width * scale;
  out.height = Math.ceil(y * scale);
  const octx = out.getContext("2d")!;
  octx.drawImage(scratch, 0, 0);

  if (opts.monochrome !== false) {
    const img = octx.getImageData(0, 0, out.width, out.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum < 170 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
  }
  return out;
}

export async function renderReceiptPng(r: ReceiptData, opts: RenderOptions): Promise<Blob> {
  const canvas = await renderReceiptCanvas(r, opts);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))), "image/png"),
  );
}
