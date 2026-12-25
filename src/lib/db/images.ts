import { uuid } from "@/lib/utils";
import { db } from "./schema";

export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

export async function saveImage(blob: Blob): Promise<string> {
  const id = uuid();
  await db.images.add({ id, type: blob.type || "image/png", data: await blob.arrayBuffer(), createdAt: Date.now() });
  return id;
}

export async function deleteImage(id: string | null | undefined): Promise<void> {
  if (id) await db.images.delete(id);
}

export async function getImageBlob(id: string): Promise<Blob | null> {
  const img = await db.images.get(id);
  return img ? new Blob([img.data], { type: img.type }) : null;
}

// --- browser-side compression (canvas) ---------------------------------------

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") return createImageBitmap(file);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Image encode failed"))), type, quality));
}

async function prepare(file: Blob) {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  if (file.size > MAX_SOURCE_BYTES) throw new Error("Image is too large (max 8 MB)");
  return loadBitmap(file);
}

/** Product photo: 512x512 cover crop, WebP (JPEG fallback). Typically 20-60 KB. */
export async function compressProductImage(file: Blob): Promise<Blob> {
  const img = await prepare(file);
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const s = Math.max(size / img.width, size / img.height);
  const w = img.width * s;
  const h = img.height * s;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  const webp = await canvasToBlob(c, "image/webp", 0.78);
  return webp.type === "image/webp" ? webp : canvasToBlob(c, "image/jpeg", 0.8);
}

/**
 * Shop logo: a display version (max 600x240) plus a receipt version: 300x120,
 * white background, greyscale with boosted contrast so it stays crisp on
 * 203-dpi thermal paper.
 */
export async function compressLogo(file: Blob): Promise<{ display: Blob; receipt: Blob }> {
  const img = await prepare(file);

  const dScale = Math.min(600 / img.width, 240 / img.height, 1);
  const d = document.createElement("canvas");
  d.width = Math.round(img.width * dScale);
  d.height = Math.round(img.height * dScale);
  d.getContext("2d")!.drawImage(img, 0, 0, d.width, d.height);
  let display = await canvasToBlob(d, "image/webp", 0.85);
  if (display.type !== "image/webp") display = await canvasToBlob(d, "image/png");

  const r = document.createElement("canvas");
  r.width = 300;
  r.height = 120;
  const rctx = r.getContext("2d")!;
  rctx.fillStyle = "#fff";
  rctx.fillRect(0, 0, 300, 120);
  const rScale = Math.min(300 / img.width, 120 / img.height);
  const rw = img.width * rScale;
  const rh = img.height * rScale;
  rctx.drawImage(img, (300 - rw) / 2, (120 - rh) / 2, rw, rh);
  const px = rctx.getImageData(0, 0, 300, 120);
  for (let i = 0; i < px.data.length; i += 4) {
    const lum = 0.299 * px.data[i] + 0.587 * px.data[i + 1] + 0.114 * px.data[i + 2];
    const v = Math.max(0, Math.min(255, (lum - 128) * 1.6 + 128));
    px.data[i] = px.data[i + 1] = px.data[i + 2] = v;
  }
  rctx.putImageData(px, 0, 0);
  const receipt = await canvasToBlob(r, "image/png");
  return { display, receipt };
}
