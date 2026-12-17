# MobileShop ERP – System Architecture

## 1. Overview & ERPNext Design Alignment

MobileShop ERP is an offline-first, cloud-ready Windows desktop ERP, POS, billing, and mobile repair management system tailored for mobile phone retailers and service centers. Its domain model draws directly from proven patterns in **Frappe ERPNext**, simplified for high-speed retail and servicing counters:

| ERPNext Concept | MobileShop ERP Implementation | Architectural Purpose |
|---|---|---|
| **Item & Item Variant** | `Product` + `ProductVariant` (storage, color, model config) | Separates shared catalog attributes from sellable SKUs and pricing |
| **Serial No & Bundle** | `SerializedDevice` (IMEI1, IMEI2, Serial No, Warranty) | Enforces one-to-one lifecycle (`IN_STOCK` → `SOLD` / `IN_REPAIR` / `RETURNED` / `DEFECTIVE`) and prevents double-selling |
| **Stock Ledger Entry (SLE)** | `StockMovement` (immutable ledger) | Every sale, purchase, adjustment, return, or repair spare-part consumption creates an auditable ledger row inside the same DB transaction |
| **POS Invoice & Sales Invoice** | `Invoice` (`SALE`, `SERVICE`, `RETURN`, `CREDIT_NOTE`) + `HeldBill` | Fast POS checkout with idempotency keys, split/partial payments, and atomic stock deduction |
| **Purchase Receipt & Invoice** | `PurchaseOrder` & `PurchaseInvoice` | Tracks supplier orders, inbound stock receiving, IMEI registration, and accounts payable |
| **Payment Entry & Cash Ledger** | `Payment` + `CashRegisterSession` + `Expense` | Links every inflow/outflow to an invoice, purchase, repair job, or expense, maintaining daily cash drawer reconciliation |
| **Warranty Claim / Maintenance** | `RepairJob` + `RepairStatusHistory` + `RepairPart` | 10-stage mobile repair workflow from intake receipt to spare-part deduction and final GST service billing |
| **India Compliance (GST)** | `gst.ts` calculator + `ShopSettings` | Configurable CGST/SGST (intra-state) vs IGST (inter-state), HSN/SAC codes, inclusive/exclusive tax modes, and rounding |
| **Role Permissions & Activity Log** | `Role`, `Permission`, `User`, `AuditLog`, `LoginHistory` | Fine-grained RBAC for Admin, Manager, Cashier, Technician, and custom roles |

---

## 2. Layered Modular Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                   1. Electron Desktop Shell (Main)                   │
│  • Splash screen & BrowserWindow (contextIsolation, no nodeInteg)    │
│  • PostgresManager (bundled portable PostgreSQL initdb/pg_ctl/dump)  │
│  • PrintService (58mm / 80mm thermal & A4 silent/dialog + PDF)       │
│  • Secure config store (Electron safeStorage for DB/JWT secrets)     │
│  • Auto-updater service (electron-updater)                           │
└───────────────────────────┬──────────────────────────┬───────────────┘
                            │ IPC (Preload Bridge)     │ Spawns / Health-checks
                            ▼                          ▼
┌────────────────────────────────────┐    ┌────────────────────────────┐
│      2. React Frontend (Vite)      │    │   3. Node.js Backend API   │
│  • MUI + Glassmorphism Theme       │◄──►│  • Express.js + TypeScript │
│  • TanStack Query + Zustand        │HTTP│  • Zod Request Validation  │
│  • Recharts + Framer Motion        │REST│  • JWT + RBAC Middleware   │
│  • Never touches PostgreSQL directly│    │  • Printing / PDF Service  │
└────────────────────────────────────┘    │  • Backup / Restore Service│
                                          └─────────────┬──────────────┘
                                                        │ Prisma ORM
                                                        ▼
                                          ┌────────────────────────────┐
                                          │  4. PostgreSQL Database    │
                                          │  • Local Managed (PG 16)   │
                                          │  • OR Remote / Cloud PG    │
                                          │  • ACID Transactions & FKs │
                                          └────────────────────────────┘
```

### Architectural Invariants
1. **Zero Direct DB Access from Renderer:** The React frontend communicates strictly over REST (`/api/v1/...`) using runtime-discovered API base URLs (provided via Electron preload `window.electronAPI.getRuntimeConfig()` or `VITE_API_URL` in web/cloud mode).
2. **No Hardcoded Localhost URLs:** Backend port (`PORT`), bind host (`HOST`), and database URL (`DATABASE_URL`) are environment/config driven. Electron dynamically allocates or configures the local API port and injects it into the renderer via preload.
3. **Desktop-Independent Business Logic:** `apps/backend` and `packages/shared` have zero dependency on `electron`. The same backend can be deployed directly to a cloud container/VM pointing to a managed PostgreSQL database.
4. **Multi-Branch Ready:** Core transactional entities include `branchId` referencing `Branch`, defaulting to the primary local branch while supporting centralized multi-branch expansion later.
5. **Atomic Inventory & Billing:** All invoice finalizations, stock adjustments, purchase receivings, and repair spare-part consumptions execute inside `prisma.$transaction` with idempotency protection and row-level checks on `SerializedDevice` status.
