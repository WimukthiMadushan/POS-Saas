"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ensureShop } from "@/lib/db/settings";

/** First run -> setup wizard, otherwise straight to billing. */
export default function Home() {
  const router = useRouter();
  useEffect(() => {
    ensureShop().then((shop) => router.replace(shop.onboardedAt ? "/pos" : "/setup"));
  }, [router]);
  return <main className="flex min-h-screen items-center justify-center text-slate-500">Kade POS…</main>;
}
