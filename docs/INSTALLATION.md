# MobileShop ERP – Local Windows Installation Guide

## Prerequisites
**None.** MobileShop ERP bundles its own Electron desktop runtime, Node.js backend service, and portable PostgreSQL database engine inside `MobileShop-ERP-Setup.exe`.

## Installing on Windows
1. Double-click `MobileShop-ERP-Setup.exe`.
2. Choose your preferred installation directory (or keep the default per-user path).
3. Keep **Create Desktop Shortcut** enabled for quick counter access.
4. Click **Install**, then launch **MobileShop ERP** when finished.

## First-Launch Guided Setup
On first launch, MobileShop ERP automatically:
1. Displays the branded splash screen while initializing a dedicated local PostgreSQL data directory under `%APPDATA%\MobileShop ERP\pgdata`.
2. Generates unique, encrypted local database and JWT credentials stored via Windows DPAPI (`safeStorage`).
3. Applies all version-controlled Prisma database migrations.
4. Launches the First-Launch Setup Wizard inside the app where you configure:
   - **Store Details**: Shop name, phone, email, address.
   - **GST & Billing**: Home state, GSTIN, Tax Inclusive/Exclusive default, thermal paper size (`58mm`, `80mm`, or `A4`).
   - **Administrator Account**: Your primary Admin username and password.

## Daily Usage & Clean Shutdown
- Closing the application window cleanly stops the local backend API and shuts down the managed PostgreSQL instance (`pg_ctl stop -m fast`).
- If Windows loses power unexpectedly, stale PostgreSQL lock files are automatically verified and recovered on the next launch.
