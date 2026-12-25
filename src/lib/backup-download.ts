"use client";

import { exportBackupJson } from "@/lib/db/backup";

/** Create the backup file and hand it to the browser as a download (or share sheet on phones). */
export async function downloadBackup(): Promise<void> {
  const { json, fileName } = await exportBackupJson();
  const blob = new Blob([json], { type: "application/json" });
  const file = new File([blob], fileName, { type: "application/json" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (/Android|iPhone|iPad/i.test(navigator.userAgent) && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: fileName });
      return;
    } catch {
      /* cancelled: fall back to download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
