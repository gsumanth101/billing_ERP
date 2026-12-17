# MobileShop ERP – Database Backup & Restore Guide

## Automatic Scheduled Backups
By default, MobileShop ERP creates automatic local compressed PostgreSQL backups (`.dump` format via `pg_dump`) every 24 hours when running.
- Configure schedule frequency and retention days under **Settings → Database, Backup & Restore**.
- Backups are stored locally in `%APPDATA%\MobileShop ERP\erp-data\backups\`.

## Creating a Manual Backup
1. Sign in as an **Admin** (or a role with `database:backup` permission).
2. Navigate to **Settings → Database, Backup & Restore**.
3. Click **Create Manual Backup**.
4. The backup appears immediately in the **Backup History** table with timestamp, file name, and size.
5. For off-PC safety, periodically copy `.dump` files from the backups folder to an external USB drive or cloud storage folder.

## Restoring from Backup
1. Navigate to **Settings → Database, Backup & Restore**.
2. Either click **Restore** next to an entry in Backup History, or click **Restore from File...** to pick an external `.dump` file.
3. Confirm the prompt. MobileShop ERP automatically creates a `PRE_RESTORE` safety snapshot before executing `pg_restore --clean --if-exists`.
4. Once complete, refresh or navigate across modules to verify restored records.

## Database Health Check
Click **Check Health** on the Database Maintenance tab to verify PostgreSQL connectivity, query latency, and active local port.
