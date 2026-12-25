"use client";

import { Download, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { useShop } from "@/components/shop-context";
import { BrandingFields, ReceiptFields, SectionCard, saveShop, useShopDraft } from "@/components/settings/shop-form";
import { downloadBackup } from "@/lib/backup-download";
import { BackupError, restoreBackup } from "@/lib/db/backup";
import { requestPersistentStorage } from "@/lib/db/storage";
import { useI18n } from "@/lib/i18n/client";
import { getPrintSettings, printReceipt, setPrintSettings, type DevicePrintSettings } from "@/lib/print";
import { buildReceipt } from "@/lib/receipt";
import { SAMPLE_SALE } from "@/lib/sample-receipt";
import { loadStarterCatalog } from "@/lib/starter-catalog";

function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function BackupSection() {
  const { t } = useI18n();
  const { shop } = useShop();
  const fileRef = useRef<HTMLInputElement>(null);
  const [storage, setStorage] = useState<Awaited<ReturnType<typeof requestPersistentStorage>> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void requestPersistentStorage().then(setStorage);
  }, []);

  async function backup() {
    setBusy(true);
    try {
      await downloadBackup();
      toast.success(t("backup.done"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function restore(file: File) {
    if (!window.confirm(t("backup.restoreWarn"))) return;
    setBusy(true);
    try {
      const r = await restoreBackup(await file.text());
      toast.success(`${t("backup.restored")} (${r.products} / ${r.sales})`);
      setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      toast.error(e instanceof BackupError ? e.message : t("common.error"));
      setBusy(false);
    }
  }

  return (
    <SectionCard title={t("backup.title")}>
      <p className="mb-3 text-sm text-slate-600">{t("backup.hint")}</p>
      <div className="mb-3 text-sm">
        {t("backup.last")}:{" "}
        <strong>{shop.lastBackupAt ? new Date(shop.lastBackupAt).toLocaleString() : t("backup.never")}</strong>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={backup} disabled={busy}><Download className="h-4 w-4" /> {t("backup.now")}</Button>
        <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}><Upload className="h-4 w-4" /> {t("backup.restore")}</Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void restore(f); }}
        />
      </div>
      {storage && (
        <div className="mt-4 rounded-lg bg-slate-50 p-3 text-sm">
          <div className="font-medium">{t("backup.storage")}</div>
          <div className={storage.persisted ? "text-green-700" : "text-amber-700"}>
            {storage.persisted ? t("backup.persisted") : t("backup.notPersisted")}
          </div>
          {storage.usageBytes !== undefined && (
            <div className="text-slate-600">
              {t("backup.used")}: {formatBytes(storage.usageBytes)}
              {storage.quotaBytes ? ` / ${formatBytes(storage.quotaBytes)}` : ""}
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}

export function SettingsView() {
  const { t, locale, setLocale } = useI18n();
  const { shop, fontFamily, receiptShop } = useShop();
  const [draft, setDraft] = useShopDraft(shop);
  const [allowNegative, setAllowNegative] = useState(shop.allowNegativeStock);
  const [device, setDevice] = useState<DevicePrintSettings>({ mode: "raster", autoPrint: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => setDevice(getPrintSettings()), []);

  async function save() {
    setBusy(true);
    try {
      await saveShop(shop, draft, { allowNegativeStock: allowNegative });
      setPrintSettings(device);
      toast.success(t("common.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  async function loadStarter() {
    const r = await loadStarterCatalog();
    toast.success(`${t("setup.starterLoaded")} (+${r.created})`);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex items-center">
        <h1 className="mr-auto text-xl font-bold">{t("settings.title")}</h1>
        <Button onClick={save} disabled={busy}>{busy ? t("common.saving") : t("common.save")}</Button>
      </div>

      <SectionCard title={t("settings.branding")}>
        <BrandingFields draft={draft} setDraft={setDraft} />
      </SectionCard>

      <SectionCard title={t("settings.receipt")}>
        <ReceiptFields shop={shop} draft={draft} setDraft={setDraft} />
      </SectionCard>

      <SectionCard title={t("settings.printer")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("settings.printMode")}>
            <Select value={device.mode} onChange={(e) => setDevice({ ...device, mode: e.target.value as DevicePrintSettings["mode"] })}>
              <option value="raster">{t("settings.printModeRaster")}</option>
              <option value="html">{t("settings.printModeHtml")}</option>
            </Select>
          </Field>
          <div className="flex flex-col justify-end gap-2">
            <Checkbox label={t("settings.autoPrint")} checked={device.autoPrint} onChange={(e) => setDevice({ ...device, autoPrint: e.target.checked })} />
          </div>
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setPrintSettings(device);
                void printReceipt(buildReceipt(receiptShop, SAMPLE_SALE), fontFamily, device);
              }}
            >
              {t("settings.testPrint")}
            </Button>
          </div>
        </div>
      </SectionCard>

      <BackupSection />

      <SectionCard title={t("settings.inventory")}>
        <Checkbox label={t("settings.allowNegative")} checked={allowNegative} onChange={(e) => setAllowNegative(e.target.checked)} />
      </SectionCard>

      <SectionCard title={t("settings.uiLang")}>
        <div className="flex flex-wrap items-center gap-2">
          {(["si", "en"] as const).map((l) => (
            <Button key={l} variant={locale === l ? "primary" : "secondary"} onClick={() => setLocale(l)}>
              {l === "si" ? "සිංහල" : "English"}
            </Button>
          ))}
        </div>
      </SectionCard>

      <SectionCard title={t("settings.starter")}>
        <p className="mb-2 text-sm text-slate-600">{t("setup.loadStarterHint")}</p>
        <Button variant="secondary" onClick={loadStarter}>{t("setup.loadStarter")}</Button>
      </SectionCard>
    </div>
  );
}
