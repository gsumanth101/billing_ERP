# MobileShop ERP – Desktop POS, Billing & Service Management System

Production-ready, offline-first Windows desktop ERP & POS system built for mobile phone retailers, electronics stores, and mobile repair centers.

## Key Modules
- **Dashboard**: Real-time sales, profit, cash/UPI collections, stock alerts, pending/completed repairs, interactive Recharts trends.
- **Point of Sale (POS)**: Barcode & IMEI scanning, variations, custom pricing & discounts (RBAC-protected), Indian GST (`CGST/SGST/IGST`, inclusive/exclusive), split/partial/due payments, hold & resume bills, idempotency protection, thermal (`58mm`/`80mm`) & `A4` printing/PDF.
- **Products, Categories & IMEI Tracking**: Full catalog, cost/MRP/selling/wholesale/min prices, price history, margin analysis, unique IMEI/serial lifecycle preventing double-selling.
- **Inventory Ledger**: Auditable `StockMovement` history, stock adjustments, damaged/returned tracking, valuation, low-stock alerts.
- **Mobile Servicing (10-Stage Workflow)**: Job intake & printable receipt, status tracking, technician assignment, inventory-linked spare parts deduction, advance payment & final GST service invoice.
- **Purchases & Suppliers**: Purchase orders, stock receiving with bulk IMEI registration, supplier payables & returns.
- **Customers, Payments, Cash Register & Expenses**: Customer statements (safe archival), daily cash drawer opening/closing reconciliation, expense tracking.
- **Reports & RBAC**: 19 real-time reports exportable to PDF, Excel (`.xlsx`), and CSV; Admin/Manager/Cashier/Technician & custom roles with audit & login history.
- **Local PostgreSQL & Backup/Restore**: Bundled portable PostgreSQL 16 engine with encrypted local credentials, automated migrations, manual/scheduled `pg_dump` backups & `pg_restore`.

## Workspace Structure
- `packages/shared` — Shared GST calculator, RBAC permission keys, and Zod schemas.
- `apps/backend` — Express.js + TypeScript + Prisma + PostgreSQL REST API.
- `apps/frontend` — React + TypeScript + Vite + MUI + Framer Motion + Recharts + TanStack Query + Zustand.
- `apps/desktop` — Electron shell, `PostgresManager`, printing service, and Electron Builder Windows `.exe` packaging.
- `docs/` — Architecture, API, Installation, Backup/Restore, and Cloud Migration guides.

## Development & Build Commands
```bash
npm install
npm run build
npm test
npm run package:win
```
