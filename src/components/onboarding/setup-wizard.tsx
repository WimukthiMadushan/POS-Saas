"use client";

import { Check, FileSpreadsheet, PackageOpen, ShoppingBasket, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { CsvImportDialog } from "@/components/products/csv-import-dialog";
import { BrandingFields, ReceiptFields, saveShop, useShopDraft } from "@/components/settings/shop-form";
import { useShop } from "@/components/shop-context";
import { BackupError, restoreBackup } from "@/lib/db/backup";
import { updateShop } from "@/lib/db/settings";
import { useI18n } from "@/lib/i18n/client";
import { loadStarterCatalog } from "@/lib/starter-catalog";
import { cn } from "@/lib/utils";

export function SetupWizard() {
  const { t, locale, setLocale } = useI18n();
  const { shop } = useShop();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useShopDraft(shop);
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const restoreRef = useRef<HTMLInputElement>(null);
  const steps = [t("setup.stepLanguage"), t("setup.stepShop"), t("setup.stepReceipt"), t("setup.stepCatalog")];

  // Already set up (e.g. opened /setup by hand): go to billing.
  useEffect(() => {
    if (shop.onboardedAt && !busy) router.replace("/pos");
  }, [shop.onboardedAt, busy, router]);

  async function next() {
    setBusy(true);
    try {
      if (step === 0) await updateShop({ uiLang: locale });
      if (step === 1 || step === 2) await saveShop(shop, draft);
      setStep((s) => s + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function finish(withStarter: boolean) {
    setBusy(true);
    try {
      if (withStarter) {
        await loadStarterCatalog();
        toast.success(t("setup.starterLoaded"));
      }
      await updateShop({ onboardedAt: Date.now() });
      router.replace("/pos");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
      setBusy(false);
    }
  }

  async function restore(file: File) {
    if (!window.confirm(t("backup.restoreWarn"))) return;
    setBusy(true);
    try {
      await restoreBackup(await file.text());
      toast.success(t("backup.restored"));
      window.location.replace("/pos/");
    } catch (e) {
      toast.error(e instanceof BackupError ? e.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-3xl p-4 sm:p-8">
      <h1 className="text-2xl font-bold">{t("setup.title")}</h1>
      <p className="mb-6 text-slate-600">{t("setup.subtitle")}</p>

      <ol className="mb-6 grid grid-cols-4 gap-2">
        {steps.map((label, i) => (
          <li key={label} className="flex flex-col items-center gap-1 text-center text-xs sm:text-sm">
            <span className={cn("flex h-8 w-8 items-center justify-center rounded-full font-semibold", i < step ? "bg-brand-600 text-white" : i === step ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-600")}>
              {i < step ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">{t("setup.chooseLanguage")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["si", "en"] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLocale(l)}
                  className={cn("rounded-xl border-2 p-6 text-xl font-semibold", locale === l ? "border-brand-600 bg-brand-50" : "border-slate-200 hover:bg-slate-50")}
                >
                  {l === "si" ? "සිංහල" : "English"}
                </button>
              ))}
            </div>
            <div className="border-t border-slate-100 pt-3">
              <Button variant="ghost" size="sm" onClick={() => restoreRef.current?.click()} disabled={busy}>
                <Upload className="h-4 w-4" /> {t("backup.restore")}
              </Button>
              <input
                ref={restoreRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void restore(f); }}
              />
            </div>
          </div>
        )}
        {step === 1 && <BrandingFields draft={draft} setDraft={setDraft} />}
        {step === 2 && <ReceiptFields shop={shop} draft={draft} setDraft={setDraft} />}
        {step === 3 && (
          <div className="space-y-3">
            <h2 className="text-lg font-semibold">{t("setup.catalogTitle")}</h2>
            <button onClick={() => finish(true)} disabled={busy} className="flex w-full items-start gap-3 rounded-xl border-2 border-brand-600 bg-brand-50 p-4 text-left">
              <ShoppingBasket className="mt-0.5 h-6 w-6 text-brand-700" />
              <span>
                <span className="block font-semibold">{t("setup.loadStarter")}</span>
                <span className="text-sm text-slate-600">{t("setup.loadStarterHint")}</span>
              </span>
            </button>
            <button onClick={() => setImportOpen(true)} disabled={busy} className="flex w-full items-center gap-3 rounded-xl border-2 border-slate-200 p-4 text-left hover:bg-slate-50">
              <FileSpreadsheet className="h-6 w-6" /> <span className="font-semibold">{t("setup.importCsv")}</span>
            </button>
            <button onClick={() => finish(false)} disabled={busy} className="flex w-full items-center gap-3 rounded-xl border-2 border-slate-200 p-4 text-left hover:bg-slate-50">
              <PackageOpen className="h-6 w-6" /> <span className="font-semibold">{t("setup.startEmpty")}</span>
            </button>
          </div>
        )}
      </div>

      {step < 3 && (
        <div className="mt-4 flex justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy}>{t("common.back")}</Button>
          <Button size="lg" onClick={next} disabled={busy || (step === 1 && draft.name.trim().length < 2)}>{t("common.next")}</Button>
        </div>
      )}
      <CsvImportDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={() => { setImportOpen(false); void finish(false); }} />
    </main>
  );
}
