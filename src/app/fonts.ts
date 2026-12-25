import { Inter, Noto_Sans_Sinhala } from "next/font/google";

export const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

/** Used for the UI, the HTML receipt and the canvas (raster) receipt renderer. */
export const notoSinhala = Noto_Sans_Sinhala({
  subsets: ["sinhala", "latin"],
  weight: ["400", "700"],
  variable: "--font-sinhala",
  display: "swap",
});
