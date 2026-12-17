# MobileShop ERP v1.2.0 — Testing & Verification Report

## 1. Automated Unit & Integration Test Suites

All test suites ran and passed after the v1.2.0 feature and layout updates:

| Suite | Command | Environment | Result |
|---|---|---|---|
| Shared Business Logic (`@mobileshop/shared`) | `npm run test:shared` | Vitest (`gst.test.ts`) | **6 / 6 passed** |
| Frontend UI & Components (`@mobileshop/frontend`) | `npm run test:frontend` | Vitest + JSDOM (`components.test.tsx`) | **8 / 8 passed** |
| Desktop PostgreSQL Manager (`@mobileshop/desktop`) | `npm run test:desktop` | Vitest + Portable PG 16.8 (`postgresManager.test.ts`) | **2 / 2 passed** |
| Backend API & DB Integration (`@mobileshop/backend`) | `npm run test:backend` | Vitest + Supertest + Portable PG 16.8 (`integration.test.ts`) | **8 / 8 passed** |

### Covered Integration & Unit Scenarios
- **Initial Setup & RBAC**: Bootstrapping store settings, Admin/Cashier/Technician roles, permission guards (403 on unauthorized settings changes).
- **Products, Stock & IMEI Enforcement**: Category & product creation, stock adjustments, supplier purchase stock-in with IMEIs, bulk IMEI add/remove, defective status updates, prevention of double-selling sold IMEIs, and toggleable global IMEI billing enforcement.
- **POS & Billing**: Inline customer auto-creation, GST calculations (CGST+SGST & IGST, tax-inclusive/exclusive), split/partial payments, invoice cancellation, sales returns, invoice PDF rendering, and `POST /api/v1/products/scan-batch` multi-barcode resolution.
- **Mobile Servicing**: Service job registration, intake receipt PDF, workflow status transitions, spare part deduction, and final service invoice generation.
- **Accounts, Dashboard & Exports**: Dashboard range KPIs (`monthlySales`, `totalRevenue`, `totalPurchases`, `stockMovementSummary`, `paymentBreakdown`), `GET /api/v1/accounts/summary` (Profit & Loss, Receivables, Payables, Cashbook, GST summary), GST reports, and CSV/Excel exports for sales, inventory stock, and customers.
- **Database Backup & Restore**: Live PostgreSQL backup creation and restore verification with record persistence.
- **UI Resilience**: `AppErrorBoundary` crash recovery fallback, `ShortcutsHelpDialog` rendering (`F1`), `NumberField` leading-zero prevention, `InvoiceDesigner` live preview, and `ImeiManagerDialog` bulk input.

---

## 2. Packaged Windows Installer (`MobileShop-ERP-Setup.exe`) Verification

- **Artifact**: `apps/desktop/release/MobileShop-ERP-Setup.exe` (v1.2.0, NSIS installer)
- **Bundling Check**: `prepare-bundle.cjs` staged 269 production packages and verified `require("./dist/app.js")` in isolation with zero errors.
- **Observed Live Installed EXE Checks** (`MobileShop ERP.exe`, CDP + HTTP verification):
  - Silent installation to an isolated directory completed cleanly.
  - First launch initialized local PostgreSQL 16.8, ran all 3 Prisma migrations, started the Express API on `127.0.0.1:4848`, and rendered `SetupWizardPage` non-blank (`appVersion: "1.2.0"`, `isPackaged: true`).
  - Live API & UI checks verified store initialization, login, Dashboard live charts & KPIs, `F1` Keyboard Shortcuts modal, `F2` POS navigation with **Dynamic Barcode Scan Queue** and zero overlapping clickable buttons/chips in `main`, `AccountsPage`, and `BackupRestorePage`.
  - Restart recovery confirmed `PostgresManager` reuses an already-running local PostgreSQL instance (`postmaster.pid` port detection in `0.43s`) and skips redundant migrations (`0.11s`).
