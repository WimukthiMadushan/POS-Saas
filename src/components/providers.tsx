"use client";

import { useEffect } from "react";
import { I18nProvider } from "@/lib/i18n/client";
import { Toaster } from "@/components/ui/toast";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  return (
    <I18nProvider>
      {children}
      <Toaster />
    </I18nProvider>
  );
}
