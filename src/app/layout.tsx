import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import { inter, notoSinhala } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Kade POS", template: "%s · Kade POS" },
  description: "Fast bilingual (Sinhala & English) billing for local shops. Works offline; data stays on your device.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Kade POS", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/icon-192.png" },
};

export const viewport: Viewport = {
  themeColor: "#15803d",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${notoSinhala.variable}`}>
      <body className="font-sans">
        <Providers>{children}</Providers>
        <div id="print-root" />
      </body>
    </html>
  );
}
