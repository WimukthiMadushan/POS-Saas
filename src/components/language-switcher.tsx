"use client";

import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale } = useI18n();
  return (
    <div className={cn("inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm", className)} role="group" aria-label="Language">
      {(["si", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLocale(l)}
          aria-pressed={locale === l}
          className={cn("rounded-md px-3 py-1", locale === l ? "bg-brand-600 text-white" : "text-slate-700 hover:bg-slate-100")}
        >
          {l === "si" ? "සිංහල" : "English"}
        </button>
      ))}
    </div>
  );
}
