import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-3xl font-bold">404</h1>
      <p className="text-slate-600">Page not found · පිටුව හමු නොවීය</p>
      <Link href="/pos" className="text-brand-700 underline">Kade POS</Link>
    </main>
  );
}
