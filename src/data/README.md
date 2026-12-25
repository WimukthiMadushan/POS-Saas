# Built-in data

Everything a new shop starts with lives in this folder, one file per kind of data.

| File | Contents |
|---|---|
| `categories.json` | 11 product categories, each with a `key` and English and Sinhala names |
| `products.json` | 100 starter products (`sku`, `barcode`, `category` key, `nameEn`, `nameSi`, `unit`, `buyPrice`, `sellPrice`, `stock`, `lowStock`, `quickTile`) |
| `shop-defaults.json` | Default receipt footers, receipt and app language, paper size, currency, time zone |
| `index.ts` | Loads and checks the files above |

Rules for `products.json`:

* `unit` is one of `PCS`, `KG`, `G`, `L`, `PKT`. Only `KG` and `L` may have decimal stock.
* Prices are LKR strings such as `"250.00"`. `sellPrice` must not be below `buyPrice`.
* `barcode` is a valid EAN-13 or `null` for loose items. The sample barcodes use the
  in-store `21…` range so they never clash with real manufacturer barcodes.
* Names, SKUs and barcodes must be unique.

`npm test` checks all of this (`tests/data.test.ts`), so a mistake is caught before it
reaches a shop.

A shop's own data (the products it adds, edits or removes, its bills and stock
history) is not stored here. It lives on the shop's device in IndexedDB, in the
separate tables defined in `src/lib/db/schema.ts`, and can be saved to a backup file
from Settings.
