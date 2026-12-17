# MobileShop ERP — Release Notes

## v1.2.0 — Production Polish, Financial Accounts, Keyboard Navigation & Window Resilience

### Highlights
- **Blank-Screen & Startup Recovery Protection**:
  - Added React `AppErrorBoundary` and backend connection retry card so unexpected UI or startup errors never leave a blank screen.
  - Added Electron `did-fail-load` retry/recovery fallback and `render-process-gone` auto-recovery in the desktop main process.
- **Full Keyboard Shortcut System (`F1` Help Dialog)**:
  - Implemented all 21 keyboard shortcuts (`F1`–`F12`, `Ctrl+N`, `Ctrl+S`, `Ctrl+P`, `Ctrl+F`, `Ctrl+B`, `Ctrl+H`, `Ctrl+D`, `Ctrl+K`, `Esc`) across navigation and active page workflows.
  - Added shortcut badges on sidebar navigation, Quick Action dropdown menu, Global Search (`Ctrl+K`) focus, and Window Full Screen (`F11`) toggle.
- **Financial Accounts & Cashbook Module**:
  - Added **Accounts** module (`GET /api/v1/accounts/summary` + `AccountsPage`) featuring Profit & Loss, GST Output vs Input summary, Accounts Receivable, Accounts Payable, and chronological Cashbook Ledger with running balance.
- **Dashboard & Analytics Enhancements**:
  - Added quick date presets (**Today**, **This Week**, **This Month**, **This Year**, **Custom Range**).
  - Added **Monthly Sales**, **All-Time Total Revenue**, **Total Purchases**, **Payment Method Breakdown**, and **Stock Movement Overview (Inward vs Outward)** charts backed by live PostgreSQL queries.
- **Navigation, Exports & Table Pagination**:
  - Added **Backup & Restore** directly in the sidebar, plus Breadcrumbs and Recently Visited screen chips.
  - Added Customer Directory export to **Excel** and **CSV** (`GET /api/v1/customers/export`).
  - Added pagination (`TablePagination`, 25 rows/page default) across Invoices, Products, Inventory, Customers, Suppliers, Purchases, Servicing, Payments, Expenses, Accounts, Users, and Backups.
- **Packaging & Upgrade Safety**:
  - Version bumped to `1.2.0` across all packages; NSIS installer preserves existing shop data across upgrades.

---

## v1.1.1 — Bulk IMEI Manager, Product Images, Invoice Designer & Seamless Upgrades
- Added Product image uploads, Bulk Excel/CSV Stock Upload, Invoice Designer with live preview, SMTP Email Invoices, toggleable global IMEI billing enforcement, and Bulk IMEI Add/Remove manager.
- Improved portable PostgreSQL startup reliability and silent in-place upgrades.
