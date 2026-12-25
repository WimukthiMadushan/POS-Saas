# Setting up Kade POS in your shop

Kade POS runs inside the web browser on your phone, tablet or computer. You do not
need an account or a password, and your data never leaves your device.

## 1. Install the app

1. Open the Kade POS link in **Chrome** (Android / Windows) or **Safari** (iPhone / iPad).
2. Install it:
   * Chrome: menu ⋮ → **Install app** (or **Add to Home screen**).
   * Safari: Share → **Add to Home Screen**.
3. Open it once while you are online. After that it works with no internet.

Installing also tells the browser to protect your data from automatic clean-up.
You can check this under **Settings → Backup & restore**.

## 2. First-time setup (about 5 minutes)

1. Choose **සිංහල** or **English**. You can change this at any time from the top bar.
2. Enter the shop name, address and phone. Optionally upload your logo and edit the
   thank-you lines printed at the bottom of each receipt.
3. Choose the receipt language (Sinhala, English or both) and your paper size:
   58 mm or 80 mm for thermal printers, A4 for normal printers.
4. Add your items. Choose **Load starter items** (100 common shop items with
   Sinhala names), **Import from CSV**, or start with an empty list.

## 3. Printer

* Connect the receipt printer to the device (USB or Bluetooth) and set it up as a
  normal printer in Windows / Android.
* In **Settings → Printer**, choose:
  * **Image print**: best for Sinhala on low-cost thermal printers. The receipt is
    sent as a black-and-white picture, so Sinhala letters always print correctly.
  * **Browser print**: sends text. Use it for A4 or printers that have good fonts.
* Press **Test print**. In the print window, pick your printer, set margins to
  **None** and turn off headers and footers.

## 4. Back up your data (important)

Everything is stored only on this device. If the device is lost or reset, the data
is lost too, unless you have a backup.

* **Settings → Backup & restore → Back up now** saves a `.json` file. Keep copies
  somewhere safe: a pen drive, Google Drive, or email it to yourself.
* The app shows a reminder when 7 days have passed since your last backup.
* To move to a new device or recover data, use **Restore from backup file**. You
  can do this from the first setup screen or from Settings. Restoring **replaces**
  all data on that device with the data in the file.

## 5. Daily use

* **Billing:** scan a barcode, search in Sinhala or English, or tap an item. For
  loose items (kg / litre), type the weight, for example `0.5`. Press **Pay** and
  enter the cash received to see the change.
* **Hold** keeps a bill aside while you serve the next customer.
* **Bills:** find any old bill to reprint it, share it, or refund some or all items.
  Refunded items go back into stock automatically.
* **Reports:** today's sales and profit, any date range, top items, and a CSV export.
* **Products:** edit prices, add stock (**+**), and set a low-stock alert level.

## Product CSV format

Download the template from **Products → Import CSV**. Columns:

`sku, barcode, name_en, name_si, category_en, category_si, unit, buy_price, sell_price, stock_qty, low_stock_threshold, quick_tile`

Only `name_en` and `sell_price` are required. The unit is one of `PCS`, `KG`, `G`, `L`, `PKT`. An item whose barcode, SKU or
English name already exists is updated instead of being added twice.
