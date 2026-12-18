# MobileShop ERP v2.0.0 — Testing & Verification Report

## 1. Automated Unit & Integration Test Suites

All test suites ran and passed against the final v2.0.0 source code:

| Suite | Command | Environment | Result |
|---|---|---|---|
| Shared Validation, Formatting & GST (`@mobileshop/shared`) | `npm run test:shared` | Vitest (`gst.test.ts`, `validation.test.ts`) | **8 / 8 passed** |
| Frontend UI & Components (`@mobileshop/frontend`) | `npm run test:frontend` | Vitest + JSDOM (`components.test.tsx`) | **18 / 18 passed** |
| Desktop PostgreSQL Manager (`@mobileshop/desktop`) | `npm run test:desktop` | Vitest + Portable PG 16.8 (`postgresManager.test.ts`) | **2 / 2 passed** |
| Backend API & DB Integration (`@mobileshop/backend`) | `npm run test:backend` | Vitest + Supertest + Portable PG 16.8 (`integration.test.ts`) | **10 / 10 passed** |

### Covered v2.0.0 Integration & Unit Scenarios
- **Initial Setup & RBAC**: Bootstrapping store profile + Recovery Key, Admin/Cashier/Technician roles, and RBAC guards (`403` on unauthorized routes).
- **Formatting, Validation, Signup & Offline Recovery**: Shared phone/email/GSTIN/SKU/HSN/username formatters and validators, `POST /api/v1/auth/signup` (`CASHIER`/`TECHNICIAN` registration with offline Recovery Key), `POST /api/v1/auth/recovery-key`, `POST /api/v1/auth/forgot-password/find-account` (lost username lookup), and `POST /api/v1/auth/forgot-password/reset` (with and without username).
- **Products, Stock, Barcode & IMEI Enforcement**: Product image upload/removal, bulk Excel upload, batch multi-barcode scan (`POST /api/v1/products/scan-batch`), bulk IMEI add/remove, defective status updates, prevention of double-selling sold IMEIs, global IMEI enforcement toggle, and safe `DELETE /products/:id` + `POST /products/bulk-delete` (permanently deletes unused products or archives billed ones).
- **POS, Invoice Editing with Revision History, Delete, Servicing, Accounts & Analytics**: Inline customer billing, CGST+SGST & IGST calculations, split/partial payments, invoice PDF export, `PUT /api/v1/invoices/:id` (edits items/quantities/prices/notes/customer with mandatory `editNotes`, reconciles stock/IMEIs, and persists `InvoiceRevision` snapshots retrievable via `GET /api/v1/invoices/:id/revisions`), `DELETE /api/v1/invoices/:id` + `POST /api/v1/invoices/bulk-delete` stock restoration, `GET /api/v1/pos/highlights` (recently sold & frequent sellers), expanded `GET /api/v1/search/global`, Mobile Servicing 10-step transitions + spare parts + service invoice, `GET /api/v1/accounts/summary`, `GET /api/v1/dashboard` (`inventoryValue`, growth metrics, recentPurchases, outstandingCustomers), new analytics reports (`stock-aging`, `service-profitability`, `customer-insights`, `supplier-payments`), and CSV/Excel exports.
- **Database Backup & Restore**: Live PostgreSQL backup creation and restore verification across all 5 Prisma migrations (including `20261218053000_add_invoice_revisions`).
- **Frontend Component Coverage**: `LoginPage` (`Sign In`, `Create Account (Sign Up)`, `Forgot username or password?`), `SetupWizardPage`, `CameraBarcodeDialog` (offline camera & USB/manual barcode submission), `PosPage` (Full Billing Screen, Background Camera toggle, checkbox bulk remove, Clear All), `InvoiceEditDialog` (required edit history notes & prior revision log), `Illustration` (bundled unDraw SVGs), `StatCard`, `DataTable` (search, sort, row checkboxes, `bulkActions`, sticky actions, empty states), `CommandPalette`, `ShortcutsHelpDialog`, `NumberField`, `InvoiceDesigner`, `ImeiManagerDialog`, `EmptyState`, and `AppErrorBoundary`.

---

## 2. Packaged Windows Installer (`MobileShop-ERP-Setup.exe`) Verification

- **Artifact**: `apps/desktop/release/MobileShop-ERP-Setup.exe` (v2.0.0, x64 NSIS installer) & `apps/desktop/release/win-unpacked/MobileShop ERP.exe`
- **Bundling Check**: `prepare-bundle.cjs` staged 269 production packages and verified `require("./dist/app.js")` in isolation with zero errors; Vite bundled all 18 local unDraw SVG illustrations directly into the renderer assets.
- **Observed Live Packaged EXE Verification (`win-unpacked\MobileShop ERP.exe`, CDP + HTTP)**:
  - Cold first launch initialized portable PostgreSQL 16.8, applied all 5 Prisma migrations, started Express API, and rendered `SetupWizardPage` non-blank in `32.8s` (`appVersion: "2.0.0"`, `isPackaged: true`) with bundled unDraw SVG illustrations verified (`complete: true`, `naturalWidth: 506`).
  - Live UI checks verified `LoginPage` (**Create Account (Sign Up)** tab + **Forgot username or password?** offline recovery modal), **Dashboard** (live KPIs, `Inventory Movement Overview`, and `Widgets` popover), **`Ctrl+K` Command Palette**, **`F2` Billing / POS** (Split View / Full Billing Screen toggle, Background Camera toggle, **Barcode Device: Ready** indicator, manual barcode add, checkbox **Remove Selected**, zero overlapping clickable buttons), **Products → IMEI Manager** camera scan + **Remove All** / per-row **Delete Product** + sticky `Actions`, and **Invoices & Billing** (non-clipped sticky `Actions`, row checkbox **Delete Selected**, **Remove All**, per-row **Delete Invoice Permanently**, and **Edit Invoice** saving **`Edit History & Notes (1)`** permanently across PostgreSQL restarts), all with zero uncaught renderer exceptions.
  - Warm restart completed cleanly in `3.7s` (skipping redundant `migrate deploy`), preserving all PostgreSQL shop, invoice revision, user, and product records (`Galaxy Mobile Center`, `PIX9PRO-256`).
