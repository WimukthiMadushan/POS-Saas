# Kade POS

A local-first, bilingual (Sinhala & English) point-of-sale app for small Sri Lankan
shops. It runs fully in the browser as an installable PWA:

* **No server, no cloud database, no login.** All shop data (products, bills,
  stock movements, settings, logo and product images) is stored on the device
  in IndexedDB.
* **Works offline.** After the first visit, a service worker serves every page,
  script and font from the device's cache.
* **Backup and restore with one click.** Data is saved to and loaded from a single
  `.json` file. The app reminds the owner when 7 days have passed since the last backup.

## Features

| Area | What it does |
|---|---|
| Setup wizard | Language → shop details, logo and receipt footers → paper size (58mm / 80mm / A4) → starter items or CSV import |
| Billing | Barcode scan and EN/SI search, quick buttons, +/− qty, weights (kg/l), hold & resume, item and bill discounts, Cash / Card / QR, change calculation |
| Products & stock | EN/SI names, buy/sell price, stock, low-stock alert, one-tap stock adjustments, CSV import/export, barcode labels |
| Receipts | English / Sinhala / both; print CSS for 58/80/A4; canvas "image print" for Sinhala on cheap thermal printers; reprint; share as an image |
| Bills & reports | History and search, refunds that put the stock back automatically, today's sales and profit, date ranges, top items, CSV export |

The app deliberately leaves out shifts, X/Z reports, petty cash, customers, loyalty,
credit, staff accounts, and sync of any kind.

## Stack

Next.js 15 (App Router, static export) · TypeScript · Tailwind CSS · Dexie.js (IndexedDB) ·
Zustand · Noto Sans Sinhala (self-hosted at build time) · Vitest + fake-indexeddb.

## Develop

```bash
npm install
npm run dev          # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm run build` | Builds a static site into `out/` and writes the offline precache list into `out/sw.js` |
| `npm start` | Serves `out/` on http://localhost:3000 |
| `npm test` | Unit tests (checkout math, refunds, backup/restore, receipts, CSV, ...) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |

To deploy, copy `out/` to any static host (Netlify, Cloudflare Pages, GitHub Pages,
or a folder on a local web server). The site must be served over HTTPS (or from
`localhost`) for the service worker and the "Install app" prompt to work.

## Code map

```
src/data/                built-in data, one JSON file each: categories, 100 starter products, shop defaults
src/app/                 pages (all client-side; bill details live at /bills/view/?id=…)
src/lib/db/              Dexie schema and data operations
  schema.ts              tables: shop, categories, products, sales, stockMovements, images
  sales.ts               checkout() and refundSale(), each in a single transaction
  products.ts            product validation, stock adjustments, CSV import
  backup.ts              JSON backup / restore (validated with zod), 7-day reminder
  images.ts              in-browser image compression (WebP + greyscale receipt logo)
  reports.ts, export.ts  report summaries, CSV exports
src/lib/pos/             pure checkout math (integer cents and milli-units) and the cart
src/lib/receipt*.ts      receipt model, text rendering and the canvas raster renderer
src/lib/i18n/            en.json / si.json dictionaries
public/sw.js             offline service worker (precache list injected by scripts/generate-sw.mjs)
```

Money is stored as integer cents and quantities as integer thousandths, so a bill
total can never drift because of floating-point rounding.

For the shop owner's guide, see [docs/SETUP_LOCAL_SHOP.md](docs/SETUP_LOCAL_SHOP.md).
