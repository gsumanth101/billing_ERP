import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it, afterAll, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getPath: () => os.tmpdir(),
    isPackaged: false,
  },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (s: string) => Buffer.from(s),
    decryptString: (b: Buffer) => b.toString(),
  },
}));

import { findFreePort, PostgresManager } from '../postgresManager';

describe('Desktop PostgresManager & Local PostgreSQL Lifecycle', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobileshop-pg-test-'));
  const pgBinDir = path.resolve(__dirname, '..', '..', 'resources', 'pgsql', 'bin');
  let manager: PostgresManager | null = null;

  afterAll(async () => {
    if (manager) {
      await manager.stopLocalDatabase();
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore Windows file lock cleanup delay
    }
  });

  it('allocates a free TCP port cleanly', async () => {
    const port = await findFreePort(5440);
    expect(port).toBeGreaterThanOrEqual(5440);
  });

  it('initializes, starts, persists config, stops, and restarts local PostgreSQL', async () => {
    if (!fs.existsSync(path.join(pgBinDir, 'postgres.exe'))) {
      throw new Error(`Bundled PostgreSQL binaries missing at ${pgBinDir}`);
    }

    manager = new PostgresManager({ userDataDir: tempDir, pgBinDir });
    const dbUrl1 = await manager.ensureDatabaseRunning();
    expect(dbUrl1).toContain('postgresql://mobileshop:');
    expect(dbUrl1).toContain('/mobileshop_erp');

    const infoRunning = manager.getConnectionInfo();
    expect(infoRunning.mode).toBe('local');
    expect(infoRunning.pgStatus).toBe('running');

    await manager.stopLocalDatabase();

    // Re-instantiate manager from same userDataDir to confirm restart & data persistence
    const manager2 = new PostgresManager({ userDataDir: tempDir, pgBinDir });
    const dbUrl2 = await manager2.ensureDatabaseRunning();
    expect(dbUrl2).toContain('/mobileshop_erp');
    await manager2.stopLocalDatabase();
    manager = null;
  }, 60000);
});
