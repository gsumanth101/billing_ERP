# MobileShop ERP – REST API Documentation

Base URL (Runtime Configured): `<API_ORIGIN>/api/v1`  
Health Check: `GET <API_ORIGIN>/health`

All protected routes require header:  
`Authorization: Bearer <JWT_TOKEN>`  
Optional Multi-Branch Header: `x-branch-id: <BRANCH_UUID>`

---

## 1. Setup & Authentication
- `GET /setup/status` — Check whether first-run setup & admin creation is needed.
- `POST /setup/initialize` — Initialize shop profile, GST defaults, first `ADMIN` user, and store Recovery Key.
- `POST /auth/login` — Authenticate username/password; returns JWT token, user profile, branch, and RBAC permissions.
- `POST /auth/signup` — Create a self-registered staff account (`CASHIER` or `TECHNICIAN`) and return its offline Recovery Key.
- `GET /auth/me` — Return currently authenticated user context.
- `POST /auth/change-password` — Update current user's password.
- `POST /auth/recovery-key` — Set or regenerate the current user's offline Recovery Key.
- `POST /auth/forgot-password/find-account` — Recover lost `@username` via Recovery Key, active `RECOVERY-CODE.txt`, or registered mobile/email.
- `POST /auth/forgot-password/reset` — Reset password offline using a saved Recovery Key or `RECOVERY-CODE.txt` (works even if `@username` is omitted).
- `GET /search/global?q=<query>` — Search across products, IMEIs, customers, suppliers, invoices, purchases, repair jobs, and payment transactions.

## 2. Catalog & IMEI Devices
- `GET /categories`, `POST /categories`, `PUT /categories/:id`, `DELETE /categories/:id`
- `GET /brands`, `POST /brands`
- `GET /units`, `POST /units`
- `GET /products?q=&categoryId=&status=&lowStock=`
- `DELETE /products/:id`, `POST /products/bulk-delete` — Remove single, selected, or all products cleanly (archives items linked to historical bills).
- `GET /products/scan/:code` — Fast barcode or IMEI/serial lookup for POS.
- `POST /products`, `PUT /products/:id`, `POST /products/bulk-price`
- `GET /products/:id/price-history`
- `POST /products/:id/image` — Multipart product image upload (`image` field).
- `GET /devices?q=&status=&productId=`, `POST /devices` — Register & inspect IMEI/serial-tracked devices.

## 3. Inventory Ledger
- `GET /inventory/movements?productId=` — Auditable stock movement ledger.
- `POST /inventory/adjust` — Stock in, stock out, damaged write-off, or return adjustments (`inventory:adjust`).
- `POST /inventory/transfer` — Branch stock transfer (`inventory:transfer`).
- `GET /inventory/valuation` — Cost value, retail value, low-stock & out-of-stock alerts.

## 4. Point of Sale (POS), Sales & Invoices
- `GET /pos/highlights` — Return `recentlySoldIds` and `frequentlySoldIds` from finalized invoices.
- `POST /products/scan-batch` — Batch resolve scanned barcodes/IMEIs for dynamic multi-scan billing.
- `GET /invoices?q=&paymentStatus=&invoiceType=&customerId=&startDate=&endDate=`
- `GET /invoices/:id`
- `POST /invoices` — Atomic POS checkout with `idempotencyKey`, GST calculation, stock deduction, IMEI marking, and split/partial/due payments.
- `POST /invoices/:id/payments` — Record partial or remaining balance payments against due invoices.
- `POST /invoices/:id/cancel` — Cancel finalized invoice and restore stock/IMEIs (`invoices:cancel`).
- `GET /invoices/:id`, `GET /invoices/:id/revisions` — Inspect invoice details and revision edit history with notes.
- `PUT /invoices/:id` — Edit a finalized invoice (items, quantities, prices, customer, tax mode, discount, notes) with mandatory `editNotes`, preserving before/after snapshots in `InvoiceRevision` and reconciling stock/IMEIs atomically.
- `DELETE /invoices/:id`, `POST /invoices/bulk-delete` — Delete single, selected, or all invoices cleanly and restore finalized stock/IMEIs (`invoices:cancel`).
- `POST /invoices/:id/return` — Issue sales return / credit note and restore stock/IMEIs (`sales:return`).
- `GET /invoices/:id/pdf?paper=58mm|80mm|A4` — Generate thermal or A4 PDF invoice.
- `GET /held-bills`, `POST /held-bills`, `DELETE /held-bills/:id`

## 5. Customers & Suppliers
- `GET /customers?q=&includeInactive=`, `GET /customers/:id`, `POST /customers`, `PUT /customers/:id`, `DELETE /customers/:id` (archives customers with invoice history).
- `GET /suppliers?q=`, `POST /suppliers`, `PUT /suppliers/:id`

## 6. Purchases
- `GET /purchases/orders`, `POST /purchases/orders`
- `GET /purchases`, `POST /purchases` (receives stock, registers IMEIs, updates purchase price history)
- `POST /purchases/:id/payments`, `POST /purchases/:id/return`

## 7. Mobile Repair & Servicing
- `GET /repairs?q=&status=&technicianId=`, `GET /repairs/:id`
- `POST /repairs` — Register device intake job & optional advance payment.
- `PATCH /repairs/:id/status` — Progress across the 10 repair workflow statuses with history log.
- `POST /repairs/:id/parts` — Consume spare part from inventory.
- `POST /repairs/:id/invoice` — Generate final GST service invoice deducting advance paid.
- `GET /repairs/:id/receipt-pdf` — Printable intake service receipt PDF.

## 8. Payments, Cash Register & Expenses
- `GET /payments?method=&direction=`
- `GET /cash-register/current`, `GET /cash-register/sessions`, `POST /cash-register/open`, `POST /cash-register/close`
- `GET /expenses/categories`, `POST /expenses/categories`, `GET /expenses`, `POST /expenses`, `DELETE /expenses/:id`

## 9. Dashboard & Reports
- `GET /dashboard?startDate=&endDate=` — Live database KPIs (`inventoryValue`, `salesGrowthPercent`, `previousPeriodSales`, etc.), trends, top products, category sales, recent invoices/purchases, outstanding customers, and recent transactions.
- `GET /reports/:type?startDate=&endDate=` — Supports `daily-sales`, `weekly-sales`, `monthly-sales`, `yearly-sales`, `product-sales`, `category-sales`, `profit-margin`, `purchase`, `inventory`, `stock-valuation`, `stock-aging`, `low-stock`, `customer`, `customer-insights`, `customer-outstanding`, `supplier-outstanding`, `supplier-payments`, `payments`, `expenses`, `gst`, `repair-jobs`, `service-profitability`, `technician-performance`.
- `GET /reports/:type/export?format=pdf|xlsx|csv&startDate=&endDate=`

## 10. Users, Roles, Audit, Settings & Database Maintenance
- `GET /permissions`, `GET /roles`, `POST /roles`, `PUT /roles/:id`
- `GET /users`, `POST /users`, `PUT /users/:id`
- `GET /audit/logins`, `GET /audit/logs`
- `GET /branches`, `POST /branches`
- `GET /settings`, `PUT /settings`, `POST /settings/logo`
- `GET /database/health`, `GET /database/backups`, `POST /database/backup`, `POST /database/restore`
