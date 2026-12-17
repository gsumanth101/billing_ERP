import { config } from './config/env';
import { createApp } from './app';
import { ensureBaseSystemRecords } from './db/bootstrap';
import { prisma } from './db/prisma';
import { createDatabaseBackup } from './services/backupService';

let backupTimer: NodeJS.Timeout | null = null;

async function startScheduledBackupLoop() {
  try {
    const settings = await prisma.shopSettings.findUnique({ where: { id: 'default' } });
    if (!settings?.autoBackupEnabled) return;

    const intervalMs = Math.max(1, settings.backupFrequencyHours) * 60 * 60 * 1000;
    backupTimer = setInterval(async () => {
      try {
        await createDatabaseBackup({
          backupType: 'SCHEDULED',
          notes: 'Scheduled automatic local backup',
        });
      } catch (err) {
        console.error('[ScheduledBackup] Failed:', err);
      }
    }, intervalMs);
  } catch (err) {
    console.error('[ScheduledBackup] Init failed:', err);
  }
}

export async function startServer() {
  const app = createApp();

  try {
    await ensureBaseSystemRecords();
  } catch (err) {
    console.error('[Bootstrap] Base system setup failed:', err);
  }

  const server = app.listen(config.port, config.host, () => {
    console.log(`[MobileShop Backend] Listening on http://${config.host}:${config.port}${config.apiPrefix}`);
  });

  await startScheduledBackupLoop();

  const shutdown = async () => {
    if (backupTimer) clearInterval(backupTimer);
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Fatal backend startup error:', err);
    process.exit(1);
  });
}
