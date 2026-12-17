# MobileShop ERP v1.2.0 — Shop Owner User Manual

Welcome to **MobileShop ERP**, an offline-first Windows desktop application built for mobile phone shops, electronics retailers, and mobile repair & servicing centers.

---

## 1. First Launch & Store Setup

1. Launch **MobileShop ERP** from your Desktop or Start Menu shortcut.
2. Wait a few seconds while the built-in local database starts automatically.
3. On your first run, complete the 3-step setup wizard:
   - **Step 1 — Store Details**: Shop name, address, state, phone number, optional email, and GSTIN.
   - **Step 2 — Tax & Billing Preferences**: Enable or disable GST, choose CGST+SGST (Intra-State) or IGST (Inter-State), and pick default printer paper size (`58mm`, `80mm`, or `A4`).
   - **Step 3 — Owner Account**: Create your administrator username and password.

> **Tip**: All shop data is stored locally on your PC. Upgrading to a newer installer (`MobileShop-ERP-Setup.exe`) preserves all your invoices, stock, customers, and settings.

---

## 2. Workspace Navigation & Shortcuts

- **Collapsible Sidebar**: Switch between `Dashboard`, `Billing / POS`, `Sales`, `Invoices`, `Purchases`, `Products`, `Inventory`, `Categories`, `Customers`, `Suppliers`, `Mobile Servicing`, `Expenses`, `Payments`, `Accounts`, `Reports`, `Employees`, `Settings`, and `Backup & Restore`.
- **Breadcrumb & Recent Screens Bar**: Shows your current screen and lets you jump back to recently visited screens in one click.
- **Global Search (`Ctrl+K`)**: Search by product name, SKU, barcode, IMEI, customer mobile, invoice number, or repair job ID from anywhere.
- **Quick Action Menu**: Create a New Sale (`F2`), Purchase (`F6`), Repair Job (`F7`), Payment (`F8`), Product, or Customer from the top navigation bar.
- **Help (`F1`)**: View all 21 keyboard shortcuts anytime.

---

## 3. Business Dashboard (`F12`)

- Use quick date presets (**Today**, **This Week**, **This Month**, **This Year**, or **Custom Range**) to filter metrics.
- Review live cards for Today's Sales, Monthly Sales, All-Time Revenue, Purchases, Today's Profit, Pending Payments, Cash/UPI collections, Low/Out-of-Stock items, and Pending Repairs.
- Analyze **Sales & Profit Trends**, **Category-wise Sales**, **Payment Method Breakdown**, and **Stock Movement Overview (Inward vs Outward)**.

---

## 4. Fast Billing / Point of Sale (`F2`)

1. **Scan or Search**: Focus the barcode/IMEI scanner or press `F3` to search products by name or SKU.
2. **IMEI Tracking Control**: Toggle **IMEI Billing: ON / OFF** directly on the POS header (or in Settings). When ON, clicking a serialized phone prompts you to choose an in-stock IMEI; already-sold IMEIs cannot be resold.
3. **Inline Customer Entry (`F4`)**: Type a customer's mobile number or name right on the bill. Matching customers appear as clickable chips; new numbers auto-register cleanly when finalizing the invoice.
4. **Discounts & GST**: Apply item discounts or an invoice-level discount, switch between GST and Non-GST bills, and choose Tax-Inclusive or Tax-Exclusive pricing.
5. **Hold / Resume & Split Payments**: Hold pending carts and resume later, or split payments across Cash, UPI, Card, Bank Transfer, and Partial/Due balances.
6. **Complete & Print (`F9` / `F10`)**: Press `F9` to open Checkout (and `F9`/`Ctrl+S` to confirm), then preview, print (`58mm`, `80mm`, or `A4`), download PDF, or email the PDF directly.

---

## 5. Products, Images, Bulk Stock Upload & Bulk IMEI Manager

- **Product Photos**: Upload a product image when creating or editing any product; thumbnails appear in both Products and POS grids.
- **Bulk Stock Upload**: Download the pre-formatted Excel/CSV template from **Products → Bulk Upload**, fill in products, stock quantities, and comma-separated IMEIs, and import them in one batch.
- **Bulk IMEI / Serial Manager**: Open **IMEI Manager** from any product row (or **Inventory → IMEI / Serialized Devices**) to add multiple IMEIs line-by-line, mark defective devices, or bulk-remove unsold IMEIs safely.
- **Stock Exports**: Export your live catalog & stock valuation to **Excel** or **CSV**.

---

## 6. Mobile Servicing Workflow (`F7`)

1. Click **Register Repair Job (`Ctrl+N`)** to record customer details, device brand/model, IMEI, physical condition, accessories received, reported problem, estimated cost, and advance payment.
2. Print a **Service Intake Receipt PDF** immediately for the customer.
3. Advance the job through repair stages (`Device Received` → `Initial Inspection` → `Diagnosis` → `Waiting for Approval` → `Waiting for Parts` → `Repair In Progress` → `Quality Check` → `Ready for Delivery` → `Delivered`).
4. Add spare parts consumed (stock automatically deducts), enter labour/service charges, and generate the final **Service Tax Invoice**.

---

## 7. Customers, Suppliers, Purchases & Payments

- **Customers (`F4`)**: View customer purchase history, repair history, outstanding balances, and statements, and export your customer list to **Excel** or **CSV**. Customers with invoices are safely archived rather than permanently deleted.
- **Suppliers & Purchases (`F6`)**: Record supplier bills (including bulk IMEI entry on purchase), increment stock automatically, and pay down supplier balances.
- **Payments & Cash Register (`F8`)**: Open and close daily cash registers, track Cash In / Cash Out / Expected Closing balances, and filter all incoming and outgoing payments.

---

## 8. Accounts, Reports & Exports

- **Accounts**: Review **Profit & Loss**, **GST Output vs Input Net Liability**, **Accounts Receivable** (customer dues), **Accounts Payable** (supplier dues), and a chronological **Cashbook Ledger** with running balances.
- **Reports**: Run Daily/Weekly/Monthly/Yearly Sales, Product-wise, Category-wise, Profit & Margin, Stock Valuation, Low-Stock, GST, Expense, and Technician Performance reports, and export to **Excel**, **CSV**, or **PDF**.

---

## 9. Settings, Invoice Designer & Backup / Restore

- **Invoice Designer (`Settings → Invoice Designer`)**: Customize accent color, header style, logo visibility, GSTIN visibility, notes, and footer with a live side-by-side preview.
- **Email Invoices (`Settings → Email Setup`)**: Configure SMTP credentials and customize the email subject/body templates using placeholders (`{{invoiceNumber}}`, `{{customerName}}`, `{{grandTotal}}`, etc.), plus send test emails.
- **Backup & Restore**: Open **Backup & Restore** from the sidebar to check local database health, create one-click backups, browse for a `.sql`/`.backup` file, or restore a previous backup snapshot.
