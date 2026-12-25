"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getDictionary, isLocale, translate, type Locale, type TranslationKey } from "./index";

const STORAGE_KEY = "kade-pos-locale";

interface I18nValue {
  locale: Locale;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  setLocale: (l: Locale) => void;
  /** Pick the product/category name for the current UI language. */
  pickName: (en: string, si?: string | null) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/** UI language lives on the device (localStorage + shop settings); no server involved. */
export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) setLocaleState(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem(STORAGE_KEY, l);
    void import("@/lib/db/settings").then(({ updateShop }) => updateShop({ uiLang: l })).catch(() => undefined);
  }, []);

  const value = useMemo<I18nValue>(() => {
    const dict = getDictionary(locale);
    return {
      locale,
      t: (key, vars) => translate(dict, key, vars),
      setLocale,
      pickName: (en, si) => (locale === "si" && si ? si : en),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}
