# MobileShop ERP — Release Notes

## v1.2.0 — Dynamic Multi-Barcode POS, Accounts, Keyboard Navigation & Startup Resilience

### What's New
- **Dynamic Multi-Barcode Reader Queue (POS)**:
  - Added **Multi-Scan Queue** mode and **Paste Barcodes** batch dialog on **Billing / POS**, backed by `POST /api/v1/products/scan-batch`.
  - Rapidly scan multiple barcodes or IMEIs with a barcode reader into an editable dynamic list (auto-incrementing quantities, inline IMEI selection for tracked devices, stock/not-found validation), then click **Add All to Bill** at once.
- **POS, Topbar & Dashboard UI Polish**:
  - Redesigned the POS scanner/category header, product cards, cart controls (`Qty` / `Price` / `Disc`), GST/IMEI selectors, Topbar `Quick POS (F2)` / `Quick Action` buttons, and Dashboard date presets (`Today`, `This Week`, `This Month`, `This Year`) so buttons stay single-line and never overlap.
  - Updated desktop typography (`Segoe UI Variable` / `Segoe UI`) for crisp Windows readability.
- **Blank-Screen & Timeout Resilience**:
  - Added React `AppErrorBoundary`, backend connection retry UI, Electron `did-fail-load` recovery page, `render-process-gone` auto-reload, and `did-finish-load` window-show fallback.
  - Raised cold-start backend/migration timeouts to `150s` with `startup.log` diagnostics and API client timeout to `120s`.
  - Updated `PostgresManager` to read and reuse the active port from `postmaster.pid` when local PostgreSQL is already running after a restart or upgrade.
- **Full Keyboard Shortcut System (`F1` Help Dialog)**:
  - Implemented all 21 keyboard shortcuts (`F1`–`F12`, `Ctrl+N`, `Ctrl+S`, `Ctrl+P`, `Ctrl+F`, `Ctrl+B`, `Ctrl+H`, `Ctrl+D`, `Ctrl+K`, `Esc`) across navigation and active page workflows, plus sidebar shortcut badges, Quick Action menu, and `F11` Full Screen toggle.
- **Financial Accounts & Cashbook Module**:
  - Added **Accounts** (`GET /api/v1/accounts/summary` + `AccountsPage`) featuring Profit & Loss, GST Output vs Input summary, Accounts Receivable, Accounts Payable, and chronological Cashbook Ledger with running balance.
- **Dashboard & Analytics Enhancements**:
  - Added quick date presets (**Today**, **This Week**, **This Month**, **This Year**, **Custom Range**) and live metrics for **Monthly Sales**, **All-Time Total Revenue**, **Total Purchases**, **Payment Method Breakdown**, and **Stock Movement Overview (Inward vs Outward)**.
- **Navigation, Exports & Table Pagination**:
  - Added **Backup & Restore** directly in the sidebar, plus Breadcrumbs and Recently Visited screen chips.
  - Added Customer Directory export to **Excel** and **CSV** (`GET /api/v1/customers/export`).
  - Added pagination (`TablePagination`, 25 rows/page default) across Invoices, Products, Inventory, Customers, Suppliers, Purchases, Servicing, Payments, Expenses, Accounts, Users, and Backups.
- **Packaging & Upgrade Safety**:
  - Version bumped to `1.2.0` across all packages; NSIS installer (`MobileShop-ERP-Setup.exe`) preserves existing shop data across upgrades.

---

## v1.1.1 — Bulk IMEI Manager, Product Images, Invoice Designer & Seamless Upgrades
- Added Product image uploads, Bulk Excel/CSV Stock Upload, Invoice Designer with live preview, SMTP Email Invoices, toggleable global IMEI billing enforcement, and Bulk IMEI Add/Remove manager.
- Improved portable PostgreSQL startup reliability and silent in-place upgrades.
