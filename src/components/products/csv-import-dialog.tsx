"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Table, Td, Th } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { MAX_IMPORT_BYTES, parseProductCsv, type CsvParseResult } from "@/lib/csv";
import { productTemplateCsv } from "@/lib/db/export";
import { importProducts } from "@/lib/db/products";
import { downloadText } from "@/lib/download";
import { useI18n } from "@/lib/i18n/client";

export function CsvImportDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { t } = useI18n();
  const [parsed, setParsed] = useState<CsvParseResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    if (file.size > MAX_IMPORT_BYTES) return toast.error("File is larger than 2 MB");
    setParsed(parseProductCsv(await file.text()));
  }

  async function doImport() {
    if (!parsed || parsed.errors.length) return;
    setBusy(true);
    try {
      const r = await importProducts(parsed.rows);
      toast.success(`${t("products.importDone")}: +${r.created} / ${r.updated}`);
      setParsed(null);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setParsed(null); onClose(); } }} title={t("products.importTitle")} className="max-w-2xl">
      <div className="space-y-4">
        <p className="text-xs text-slate-600">{t("products.importHelp")}</p>
        <button className="text-sm text-brand-700 underline" onClick={() => downloadText("products-template.csv", productTemplateCsv())}>
          {t("products.downloadTemplate")}
        </button>
        <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} className="block text-sm" />
        {parsed && (
          <div className="space-y-3">
            <div className="flex gap-4 text-sm">
              <span className="font-medium text-green-700">{parsed.rows.length} {t("products.importPreview")}</span>
              {parsed.errors.length > 0 && (
                <span className="font-medium text-red-700">{new Set(parsed.errors.map((e) => e.row)).size} {t("products.importErrors")}</span>
              )}
            </div>
            {parsed.errors.length > 0 && (
              <div className="max-h-64 overflow-y-auto rounded border border-red-200">
                <Table>
                  <thead>
                    <tr><Th>{t("products.row")}</Th><Th>Field</Th><Th>Error</Th></tr>
                  </thead>
                  <tbody>
                    {parsed.errors.slice(0, 500).map((e, i) => (
                      <tr key={i}><Td>{e.row}</Td><Td className="font-mono text-xs">{e.field}</Td><Td>{e.message}</Td></tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            )}
            <Button onClick={doImport} disabled={busy || parsed.errors.length > 0 || parsed.rows.length === 0} className="w-full">
              {t("common.import")} ({parsed.rows.length})
            </Button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
