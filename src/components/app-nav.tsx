"use client";

import { BarChart3, DatabaseBackup, Package, Receipt, Settings, ShoppingCart, WifiOff } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useShop } from "@/components/shop-context";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { backupDue } from "@/lib/db/backup";
import { downloadBackup } from "@/lib/backup-download";
import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/pos", key: "nav.pos", icon: ShoppingCart },
  { href: "/products", key: "nav.products", icon: Package },
  { href: "/bills", key: "nav.bills", icon: Receipt },
  { href: "/reports", key: "nav.reports", icon: BarChart3 },
  { href: "/settings", key: "nav.settings", icon: Settings },
] as const;

export function AppNav() {
  const { t } = useI18n();
  const { shop, logoUrl } = useShop();
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const [snoozed, setSnoozed] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const due = backupDue(shop) && !snoozed;

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="flex h-14 items-center gap-2 px-3">
        <Link href="/pos" className="mr-2 flex items-center gap-2 font-semibold">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-8 w-8 rounded object-contain" />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">K</span>
          )}
          <span className="hidden max-w-[12rem] truncate sm:inline">{shop.name}</span>
        </Link>
        <nav className="flex flex-1 items-center gap-1 overflow-x-auto">
          {LINKS.map(({ href, key, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium",
                pathname.startsWith(href) ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden md:inline">{t(key)}</span>
            </Link>
          ))}
        </nav>
        {!online && (
          <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600" title={t("common.offline")}>
            <WifiOff className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{t("common.offline")}</span>
          </span>
        )}
        <LanguageSwitcher className="hidden sm:inline-flex" />
      </div>
      {due && (
        <div className="flex flex-wrap items-center justify-center gap-2 bg-amber-100 px-4 py-1.5 text-sm text-amber-900" role="status">
          <DatabaseBackup className="h-4 w-4" />
          {t("backup.reminder")}
          <Button
            size="sm"
            onClick={async () => {
              try {
                await downloadBackup();
                toast.success(t("backup.done"));
              } catch {
                toast.error(t("common.error"));
              }
            }}
          >
            {t("backup.now")}
          </Button>
          <button className="text-xs underline" onClick={() => setSnoozed(true)}>{t("backup.later")}</button>
        </div>
      )}
    </header>
  );
}
