import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { BackupType } from '@prisma/client';
import { config } from '../config/env';
import { prisma } from '../db/prisma';
import { AppError, recordAuditLog } from '../middleware/errorHandler';

const execFileAsync = promisify(execFile);

function resolvePgExecutable(name: string): string {
  const exeName = process.platform === 'win32' ? `${name}.exe` : name;
  if (config.pgBinDir) {
    const candidate = path.join(config.pgBinDir, exeName);
    if (fs.existsSync(candidate)) return candidate;
  }
  return exeName;
}

function parseDatabaseUrl(dbUrl: string) {
  const url = new URL(dbUrl);
  return {
    host: url.hostname,
    port: url.port || '5432',
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
  };
}

export async function createDatabaseBackup(params: {
  backupType?: BackupType;
  notes?: string;
  userId?: string;
}) {
  fs.mkdirSync(config.backupDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `mobileshop-backup-${timestamp}.dump`;
  const filePath = path.join(config.backupDir, fileName);

  const db = parseDatabaseUrl(config.databaseUrl);
  const pgDump = resolvePgExecutable('pg_dump');

  try {
    await execFileAsync(
      pgDump,
      ['-h', db.host, '-p', db.port, '-U', db.user, '-F', 'c', '-b', '-f', filePath, db.database],
      {
        env: { ...process.env, PGPASSWORD: db.password },
        maxBuffer: 1024 * 1024 * 20,
      }
    );

    const stat = fs.statSync(filePath);
    const record = await prisma.backupRecord.create({
      data: {
        fileName,
        filePath,
        sizeBytes: BigInt(stat.size),
        backupType: params.backupType || 'MANUAL',
        status: 'SUCCESS',
        notes: params.notes || null,
        createdById: params.userId || null,
      },
    });

    await recordAuditLog({
      userId: params.userId,
      action: 'DATABASE_BACKUP',
      entityType: 'BackupRecord',
      entityId: record.id,
      details: { fileName, sizeBytes: Number(stat.size), backupType: record.backupType },
    });

    await pruneOldBackups();

    return {
      ...record,
      sizeBytes: Number(record.sizeBytes),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'pg_dump failed';
    await prisma.backupRecord.create({
      data: {
        fileName,
        filePath,
        sizeBytes: BigInt(0),
        backupType: params.backupType || 'MANUAL',
        status: 'FAILED',
        notes: message,
        createdById: params.userId || null,
      },
    });
    throw new AppError(`Database backup failed: ${message}`, 500, 'BACKUP_FAILED');
  }
}

export async function restoreDatabaseBackup(backupIdOrPath: string, userId?: string) {
  let targetPath = backupIdOrPath;
  const record = await prisma.backupRecord.findUnique({ where: { id: backupIdOrPath } });
  if (record) {
    targetPath = record.filePath;
  }

  if (!fs.existsSync(targetPath)) {
    throw new AppError('Backup file not found on disk.', 404, 'BACKUP_FILE_NOT_FOUND');
  }

  // Create safety pre-restore backup first
  await createDatabaseBackup({
    backupType: 'PRE_RESTORE',
    notes: `Automatic pre-restore safety snapshot before restoring ${path.basename(targetPath)}`,
    userId,
  });

  const db = parseDatabaseUrl(config.databaseUrl);
  const pgRestore = resolvePgExecutable('pg_restore');

  await execFileAsync(
    pgRestore,
    ['-h', db.host, '-p', db.port, '-U', db.user, '-d', db.database, '--clean', '--if-exists', targetPath],
    {
      env: { ...process.env, PGPASSWORD: db.password },
      maxBuffer: 1024 * 1024 * 20,
    }
  );

  await recordAuditLog({
    userId,
    action: 'DATABASE_RESTORE',
    entityType: 'BackupRecord',
    entityId: record?.id ?? null,
    details: { filePath: targetPath },
  });

  return { restoredFrom: path.basename(targetPath) };
}

async function pruneOldBackups() {
  const settings = await prisma.shopSettings.findUnique({ where: { id: 'default' } });
  const retentionDays = settings?.backupRetentionDays ?? 30;
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  const oldRecords = await prisma.backupRecord.findMany({
    where: { backupType: 'SCHEDULED', createdAt: { lt: cutoff } },
  });

  for (const rec of oldRecords) {
    if (fs.existsSync(rec.filePath)) {
      try {
        fs.unlinkSync(rec.filePath);
      } catch {
        // ignore file unlink failure
      }
    }
    await prisma.backupRecord.delete({ where: { id: rec.id } });
  }
}
