import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import fs from 'fs';
import { config } from './config/env';
import { checkDatabaseHealth } from './db/prisma';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/authRoutes';
import catalogRoutes from './routes/catalogRoutes';
import inventoryRoutes from './routes/inventoryRoutes';
import posRoutes from './routes/posRoutes';
import partyRoutes from './routes/partyRoutes';
import purchaseRoutes from './routes/purchaseRoutes';
import repairRoutes from './routes/repairRoutes';
import financeRoutes from './routes/financeRoutes';
import reportRoutes from './routes/reportRoutes';
import adminRoutes from './routes/adminRoutes';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));

  fs.mkdirSync(config.uploadDir, { recursive: true });
  app.use('/uploads', express.static(config.uploadDir));

  app.get('/health', async (_req, res) => {
    const db = await checkDatabaseHealth();
    res.status(db.connected ? 200 : 503).json({
      success: db.connected,
      status: db.connected ? 'ok' : 'degraded',
      database: db,
      timestamp: new Date().toISOString(),
    });
  });

  const prefix = config.apiPrefix;
  app.use(prefix, authRoutes);
  app.use(prefix, catalogRoutes);
  app.use(prefix, inventoryRoutes);
  app.use(prefix, posRoutes);
  app.use(prefix, partyRoutes);
  app.use(prefix, purchaseRoutes);
  app.use(prefix, repairRoutes);
  app.use(prefix, financeRoutes);
  app.use(prefix, reportRoutes);
  app.use(prefix, adminRoutes);

  app.use(errorHandler);

  return app;
}
