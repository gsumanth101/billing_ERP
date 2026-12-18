# MobileShop ERP v2.0.0 — Shop Owner User Manual

Welcome to **MobileShop ERP v2.0.0**, an offline-first Windows desktop application built for mobile phone shops, electronics retailers, and mobile repair & servicing centers.

---

## 1. First Launch, Input Formatting & Store Setup

1. Launch **MobileShop ERP** from your Desktop or Start Menu shortcut.
2. Wait a few seconds while the built-in local database starts automatically.
3. On your first run, complete the 3-step setup wizard:
   - **Step 1 — Store Details**: Shop name, formatted contact phone (`7–15` digits), email address, and store address.
   - **Step 2 — Tax & Billing Preferences**: Home state, 15-character GSTIN (auto-uppercased & validated), GST Inclusive/Exclusive pricing mode, and default printer paper size (`58mm`, `80mm`, or `A4`).
   - **Step 3 — Owner Account & Recovery Key**: Create your administrator username (`3–32` lowercase letters/digits/`._-`), password (`6+` characters), and write down your **Account Recovery Key** (e.g. `MS-XXXX-XXXX`) for offline password recovery.

> **Tip**: All shop data is stored locally on your PC. Upgrading to a newer installer (`MobileShop-ERP-Setup.exe`) preserves all your invoices, stock, customers, and settings.

---

## 2. Sign Up, Lost Username & What If You Forget Your Password?

MobileShop ERP works 100% offline, so both account signup and full credential recovery work directly on your shop PC:

1. **Create a Staff Account (Sign Up)**:
   - On the **Sign In** screen, switch to **Create Account (Sign Up)** to register a **Cashier (POS & Billing)** or **Technician (Servicing)** login.
   - An offline **Recovery Key** (`MS-XXXX-XXXX`) is generated for your new account — write it down safely. (Admin & Manager roles remain controlled by the Store Owner in **Employees & Users**.)
2. **If You Forgot Your Username Itself**:
   - On the **Sign In** screen, click **Forgot username or password?**.
   - Enter your **Recovery Key**, **Registered Mobile / Email**, or click **Create Local Code File** and click **Find My Username** to display clickable `@username` badges for your active store logins.
   - Cashiers and technicians can also ask their Shop Owner to check **Employees & Users** for their `@username`.
3. **Resetting a Forgotten Password**:
   - **Staff / Cashiers / Technicians**: Ask your Store Owner / Administrator to click **Employees & Users → Reset Password** next to your name.
   - **Store Owner / Admin (Offline Recovery)**: Click **Forgot username or password?**, paste your saved **Recovery Key** (leave username blank if forgotten) or use **Create Local Code File** (`%APPDATA%\mobileshop-erp\RECOVERY-CODE.txt`), and set your new password.
4. **Updating Password While Signed In**:
   - Click your **Profile Avatar** in the top-right bar → **Change Password & Recovery** to update your password or generate a fresh Recovery Key anytime.

---

## 2. Workspace Navigation & Shortcuts

- **Grouped Collapsible Sidebar**: Organized into **Overview**, **Sales & Billing**, **Catalog & Stock** (including direct **IMEI / Serialized Devices**), **Parties & Servicing**, **Finance & Analytics** (including direct **Cashbook**), and **Administration**.
- **Universal Command Palette (`Ctrl+K`)**: Search Products, IMEIs, Customers, Suppliers, Invoices, Purchases, Repair Jobs, and Payments from anywhere, plus view recent searches and 7 Quick Actions.
- **Getting Started Checklist & Custom Widgets**: New shops see a 4-step interactive onboarding guide on the Dashboard, plus customizable dashboard widget toggles.
- **Help (`F1`)**: View all keyboard shortcuts anytime.

---

## 3. Business Dashboard (`F12`)

- Use quick date presets (**Today**, **This Week**, **This Month**, **This Year**, or **Custom Range**) to filter metrics.
- Review live cards for Today's Sales, Monthly Sales, All-Time Revenue, Purchases, Today's Profit, Pending Payments, Cash/UPI collections, Low/Out-of-Stock items, and Pending Repairs.
- Analyze **Sales & Profit Trends**, **Category-wise Sales**, **Payment Method Breakdown**, and **Stock Movement Overview (Inward vs Outward)**.

---

## 4. Fast Billing / Point of Sale (`F2`)

1. **Background Camera Reader, USB Barcode Device & Manual Entry**:
   - **Background Camera (`Background Camera: ON`)**: Turn on once to read QR codes and 1D barcodes continuously in the background (with an optional **Hide/Show Preview** strip) — scanned products and IMEIs add directly into the Cart without blocking the screen.
   - **Hardware Barcode Device (`Barcode Device: Ready`)**: Plug in any USB or Bluetooth barcode reader — scans add straight to the bill even when the barcode input is unfocused.
   - **Manual Barcode / Product Entry**: Type any barcode/IMEI in the top scanner bar and press `Enter` (or click **Add**), or press `F3` to search/pick products.
2. **Adjustable Split View, Full Billing Screen & Clear All**:
   - Switch between **Split View** (drag the center divider or pick `45/55`, `56/44`, `65/35` width presets) and **Full Billing Screen** for a full-width invoice table with manual product entry.
   - Click **Clear All** in the Current Bill header anytime to empty the cart and reset back to Walk-in Customer, or tick item checkboxes and click **Remove Selected** to remove multiple items at once.
2. **IMEI Tracking Control**: Toggle **IMEI Billing: ON / OFF** directly on the POS header (or in Settings). When ON, clicking a serialized phone prompts you to choose an in-stock IMEI; already-sold IMEIs cannot be resold.
3. **Inline Customer Entry (`F4`)**: Type a customer's mobile number or name right on the bill. Matching customers appear as clickable chips; new numbers auto-register cleanly when finalizing the invoice.
4. **Discounts & GST**: Apply item discounts or an invoice-level discount, switch between GST and Non-GST bills, and choose Tax-Inclusive or Tax-Exclusive pricing.
5. **Hold / Resume & Split Payments**: Hold pending carts and resume later, or split payments across Cash, UPI, Card, Bank Transfer, and Partial/Due balances.
6. **Complete & Print (`F9` / `F10`)**: Press `F9` to open Checkout (and `F9`/`Ctrl+S` to confirm), then preview, print (`58mm`, `80mm`, or `A4`), download PDF, or email the PDF directly.

---

## 5. Products, Images, Bulk Stock Upload & Bulk IMEI Manager

- **Product Photos**: Upload a product image when creating or editing any product; thumbnails appear in both Products and POS grids.
- **Bulk Stock Upload**: Download the pre-formatted Excel/CSV template from **Products → Bulk Upload**, fill in products, stock quantities, and comma-separated IMEIs, and import them in one batch.
- **Bulk IMEI / Serial Manager & Camera IMEI Scanning**: Open **IMEI Manager** from any product row (or **Inventory → IMEI / Serialized Devices**) to scan IMEIs continuously using your webcam/USB camera (**Scan IMEIs with Camera**), scan with a USB barcode reader, or add/remove IMEIs in bulk. Camera IMEI scanning is also built directly into **Purchases** and **Mobile Servicing Intake**.
- **Delete, Select Multiple & Remove All (`Invoices & Billing` and `Products`)**:
  - Every table has a sticky right-hand **Actions** column with a red **Delete (trash)** button for individual items (`Cancel Invoice` and `Delete Invoice Permanently` on Invoices; `Delete Product` on Products).
  - Tick row checkboxes to reveal **Delete Selected (N)**, or use **Remove All (N)** in the header to clear records in bulk (deleting an invoice safely restores deducted product stock and returns sold IMEIs to `IN_STOCK`).
- **Edit Invoices & Save History With Notes (`Invoices & Billing`)**:
  - Click the blue **Edit Invoice (pencil)** icon on any finalized invoice row (or **Edit Invoice** inside its detail drawer) to modify customer, line items, quantities, prices, discounts, GST mode, or bill notes.
  - Enter mandatory **Edit Reason / History Notes** before clicking **Save Edit & Record History**. Stock and IMEIs reconcile automatically and every revision (`Rev #`, editor, timestamp, notes, and total comparison) stays permanently viewable in the invoice drawer.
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
- **Reports**: Run Daily/Weekly/Monthly/Yearly Sales, Product-wise, Category-wise, Profit & Margin, **Stock Aging Analysis**, **Service Profitability**, **Customer Purchase Insights**, **Supplier Payment Tracking**, Stock Valuation, Low-Stock, GST, Expense, and Technician Performance reports, and export to **Excel**, **CSV**, or **PDF**.

---

## 9. Settings, Personalization, Invoice Designer & Backup / Restore

- **Personalization & Preferences (`Settings → Personalization & Preferences`)**: Choose **Light / Dark Theme**, **Frosted Glass / Solid** sidebar style, **Comfortable / Compact** table density, Default Dashboard range, Date Format, Dashboard widget toggles, or restore the Dashboard Onboarding Checklist.
- **Invoice Designer (`Settings → Invoice Designer`)**: Customize accent color, header style, logo visibility, GSTIN visibility, notes, and footer with a live side-by-side preview.
- **Email Invoices (`Settings → Email Setup`)**: Configure SMTP credentials and customize the email subject/body templates using placeholders (`{{invoiceNumber}}`, `{{customerName}}`, `{{grandTotal}}`, etc.), plus send test emails.
- **Backup & Restore & Opening Local PostgreSQL**: Open **Backup & Restore** (or **Settings → Database, Backup & Restore**) to check local database health, create backups, or restore from a file. To open and inspect the local PostgreSQL database directly in **psql**, **pgAdmin 4**, or **DBeaver**, click **Show DB Credentials** (reveals Host `127.0.0.1`, Port, Database `mobileshop_erp`, Username `mobileshop`, DPAPI-protected password, and Connection URI) or click **Open psql Shell** to launch an authenticated PostgreSQL command prompt immediately.
