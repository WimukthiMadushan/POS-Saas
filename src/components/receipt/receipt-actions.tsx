"use client";

import { Download, Printer, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useShop } from "@/components/shop-context";
import { useI18n } from "@/lib/i18n/client";
import { printReceipt, shareReceipt } from "@/lib/print";
import type { ReceiptData } from "@/lib/receipt";
import { renderReceiptPng } from "@/lib/receipt-canvas";

export function ReceiptActions({ data, size = "md" }: { data: ReceiptData; size?: "md" | "lg" }) {
  const { t } = useI18n();
  const { fontFamily } = useShop();
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button size={size} onClick={() => run(() => printReceipt(data, fontFamily))} disabled={busy}>
        <Printer className="h-4 w-4" /> {t("common.print")}
      </Button>
      <Button size={size} variant="secondary" onClick={() => run(() => shareReceipt(data, fontFamily))} disabled={busy}>
        <Share2 className="h-4 w-4" /> {t("common.share")}
      </Button>
      <Button
        size={size}
        variant="ghost"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const png = await renderReceiptPng({ ...data, paperWidth: data.paperWidth === "a4" ? "80mm" : data.paperWidth }, { fontFamily, scale: 2, monochrome: false });
            const url = URL.createObjectURL(png);
            const a = document.createElement("a");
            a.href = url;
            a.download = `receipt-${Date.now()}.png`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
          })
        }
      >
        <Download className="h-4 w-4" /> {t("common.download")}
      </Button>
    </div>
  );
}
