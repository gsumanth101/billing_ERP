# MobileShop ERP – Cloud Deployment & Multi-Branch Migration Guide

MobileShop ERP is built with strict layer separation so you can start 100% offline on one Windows counter PC and migrate seamlessly to a remote/cloud PostgreSQL database or centralized cloud API later.

## Phase 1: Remote Managed PostgreSQL (Same Desktop App)
1. Provision a managed PostgreSQL 16+ database (e.g., AWS RDS, Google Cloud SQL, Supabase, Neon, or self-hosted Postgres).
2. Run migrations from `apps/backend`:
   ```bash
   DATABASE_URL="postgresql://user:pass@host:5432/mobileshop_erp?schema=public" npx prisma migrate deploy
   ```
3. Optionally migrate local data using `pg_dump` (from `%APPDATA%\MobileShop ERP\erp-data\backups`) and `pg_restore` to the cloud instance.
4. In the Desktop app, open **Settings → Database, Backup & Restore**, switch **Database Mode** to **Remote / Cloud PostgreSQL**, paste the connection string, click **Apply DB Config**, and restart the app.

## Phase 2: Centralized Cloud Backend API + Multiple POS Terminals
Because `apps/backend` has zero dependency on Electron:
1. Deploy `apps/backend` to a cloud VM, Docker container, or PaaS (Node.js 20+):
   - Set environment variables from `.env.example` (`DATABASE_URL`, `JWT_SECRET`, `PORT`, `HOST=0.0.0.0`, `CORS_ORIGINS`).
   - Run `npm run prisma:migrate --workspace=@mobileshop/backend` and `node apps/backend/dist/server.js`.
2. Deploy `apps/frontend` static bundle (`apps/frontend/dist`) behind Nginx/CDN or configure desktop terminals with `VITE_API_URL=https://api.yourdomain.com/api/v1`.
3. Create additional branches under **Settings → Branches** and assign branch-specific users; every transactional table (`Invoice`, `Product`, `SerializedDevice`, `StockMovement`, `RepairJob`, `PurchaseInvoice`, `Payment`, `CashRegisterSession`) already carries `branchId`.
