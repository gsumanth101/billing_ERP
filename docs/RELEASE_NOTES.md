# MobileShop ERP — Release Notes

## v2.0.0 — Complete Product Redesign, Unified Design System, unDraw Illustrations & Business Intelligence

### Major Highlights
- **Unified v2.0.0 Design System & Navigation Shell**:
  - Redesigned every application module with consistent `PageHeader`, `StatCard` (with period growth badges), `RecordDrawer` slide-over inspection, `GlassCard`, `EmptyState`, and `DataTable`.
  - Grouped collapsible sidebar navigation across **6 logical business sections** (**Overview**, **Sales & Billing**, **Catalog & Stock**, **Parties & Servicing**, **Finance & Analytics**, **Administration**) with dedicated views for **IMEI / Serialized Devices** and **Cashbook**.
  - Added universal **`Ctrl+K` Command Palette** searching Products, IMEIs, Customers, Suppliers, Invoices, Purchases, Repair Jobs, and Payment Transactions, plus Recent Search history and 7 one-click Quick Actions.
- **Bundled Official unDraw SVG Illustrations**:
  - Integrated **18 locally bundled, crisp unDraw SVG illustrations** (`dashboard`, `pos`, `products`, `inventory`, `customers`, `suppliers`, `purchases`, `servicing`, `payments`, `accounts`, `reports`, `employees`, `settings`, `backup`, `welcome`, `empty`, `error`, `invoice`) that work **100% offline** in both light and dark themes and respect `prefers-reduced-motion`.
  - Semantic empty states distinguish between no created records, no search results, empty date ranges, and connection errors.
- **Next-Gen Dashboard & Onboarding**:
  - Added personalized welcome banner, interactive **4-step Getting Started onboarding checklist** (dismissible and restorable), customizable dashboard widget toggles, `inventoryValue` & period-over-period growth KPIs, Recent Purchases, Outstanding Customers, and Stock Movement visualizations.
- **New POS Capabilities (`GET /api/v1/pos/highlights`), Background Camera Reader & Adjustable Full Billing Screen**:
  - Added **Background Camera QR & Barcode Reader (`Background Camera: ON/OFF`)** powered locally by `@zxing/browser` with instant first-attempt camera locking (`TRY_HARDER`, 720p constraints) — reads QR & barcodes continuously in the background with optional collapsible mini-preview and adds matching products/IMEIs directly into the Cart with zero modal interruption.
  - Added **Offline Camera Scanner Dialog** (`CameraBarcodeDialog`) across **Products**, **IMEI Manager (`Products` & `Inventory`)**, **Purchases**, and **Mobile Servicing Intake**.
  - Added **Hardware Barcode Device Auto-Capture (`Barcode Device: Ready`)** alongside manual barcode/product entry: rapid USB/Bluetooth HID barcode reader keystrokes add items straight into the bill even when the cursor isn't focused in the barcode box.
  - Added **Adjustable Split View & Full Billing Screen**: drag the center divider (or pick `45/55`, `56/44`, `65/35` widths) in Split View, or switch to **Full Billing Screen** for a full-width invoice table with manual barcode entry, quick product autocomplete, **Clear All** cart reset, and streamlined customer/checkout controls.
  - Added **All / Favorites ★ / Recently Sold / Top Sellers** quick filter tabs, favorite star toggles on product cards, multi-barcode queue (`Scan Batch` / `Paste Barcodes`), and crisp zero-overlap card/checkout ergonomics.
- **Visual Mobile Servicing Progress Tracker (`RepairsPage`)**:
  - Added a 9-step visual `Stepper` and chronological `statusHistory` timeline inside the slide-over inspection drawer alongside spare parts consumption and final GST service billing.
- **Advanced Tables & Personalization Preferences**:
  - Upgraded tables across all modules with client-side/live search, sorting, column visibility toggles, bulk selection checkboxes, sticky headers, pinned right **Actions** column (never clipped or wrapped on compact viewports), CSV/Excel export, and **Comfortable / Compact** density switching.
  - Added per-row **Delete** (`Trash2`), multi-select **Delete Selected**, and **Remove All** actions across **Invoices & Billing** (safely restores product stock and in-stock IMEIs inside a DB transaction) and **Products** (deletes unused catalog items permanently or safely archives already-billed products), alongside **POS Cart** checkbox **Remove Selected** and **Clear All**.
  - Added **Edit Invoice & Revision History (`PUT /api/v1/invoices/:id`)**: edit finalized invoices (customer, items, quantities, prices, GST mode, discounts, and bill notes) with mandatory **Edit Reason / History Notes**, automatically reconciling inventory & IMEIs while saving full before/after snapshots (`InvoiceRevision`, migration `20261218053000_add_invoice_revisions`) visible in both the **Edit** modal and the **Invoices** inspection drawer.
  - Added **Settings → Personalization & Preferences** (sidebar appearance frosted/solid, table density, default dashboard range, date format, widget toggles, and onboarding reset).
- **v2.0 Analytics Reports**:
  - Added 4 new business reports: **Stock Aging Analysis** (`stock-aging`), **Service & Repair Profitability** (`service-profitability`), **Customer Purchase Insights** (`customer-insights`), and **Supplier Payment Tracking** (`supplier-payments`).
- **Text Formatting, Input Validation, Staff Sign Up, Lost Username & Local PostgreSQL Access**:
  - Standardized input formatting (auto-uppercase GSTIN/SKU/IMEI, lowercase usernames, digit-only HSN, whitespace normalization on blur, phone formatting) and inline field-level error hints across Setup, Login, Customers, Suppliers, Products, Users, and Settings, backed by human-friendly Zod validation messages.
  - Added **Create Account (Sign Up)** tab on the Sign In screen (`POST /api/v1/auth/signup`) allowing Cashier/Technician self-registration with instant offline Recovery Key issuance while keeping Admin privileges locked behind existing Admin setup.
  - Added **Forgot Username or Password (`LoginPage → Forgot username or password?`)**:
    - **Lost Username Recovery**: Look up forgotten `@username` logins using your **Recovery Key**, **Registered Phone/Email**, or **Local PC Emergency File (`RECOVERY-CODE.txt`)**, or reset directly without typing the username.
    - **Staff / Cashiers / Technicians**: Admins can reset any employee password directly via **Employees & Users → Reset Password**.
    - **Signed-in Users**: Update passwords or generate an offline Recovery Key anytime via **Topbar Profile → Change Password & Recovery**.
  - Added **Open Local PostgreSQL Database** card in **Settings → Database** and **Backup & Restore**, letting Admins reveal/copy the Host/Port/Database/User/Password/Connection URI or launch an authenticated **`psql` Shell** in one click.
- **Safe Upgrade From v1.x**:
  - Additive schema migration (`20261218032500_add_user_recovery_key`) preserves all existing PostgreSQL invoices, products, IMEIs, repairs, customers, suppliers, and settings during in-place `.exe` upgrades.

---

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
