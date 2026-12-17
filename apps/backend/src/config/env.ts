import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export interface AppConfig {
  nodeEnv: string;
  host: string;
  port: number;
  apiPrefix: string;
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  dataDir: string;
  uploadDir: string;
  backupDir: string;
  corsOrigins: string[];
  pgBinDir: string;
}

export function loadConfig(): AppConfig {
  const dataDir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
  const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(dataDir, 'uploads'));
  const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(dataDir, 'backups'));

  const corsRaw = process.env.CORS_ORIGINS || '*';
  const corsOrigins =
    corsRaw === '*'
      ? ['*']
      : corsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT || 4848),
    apiPrefix: process.env.API_PREFIX || '/api/v1',
    databaseUrl:
      process.env.DATABASE_URL ||
      'postgresql://mobileshop:mobileshop_dev_pass@127.0.0.1:5433/mobileshop_erp?schema=public',
    jwtSecret: process.env.JWT_SECRET || 'mobileshop-dev-secret-change-in-production',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
    dataDir,
    uploadDir,
    backupDir,
    corsOrigins,
    pgBinDir: process.env.PG_BIN_DIR || '',
  };
}

export const config = loadConfig();
