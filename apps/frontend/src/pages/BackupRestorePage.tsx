import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  Stack,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { apiClient } from '../api/client';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { Illustration } from '../components/Illustration';
import { LocalDbConnectCard } from '../components/LocalDbConnectCard';

export const BackupRestorePage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [restoreConfirmId, setRestoreConfirmId] = useState<string | null>(null);
  const [dbConfig, setDbConfig] = useState<{ mode: string; pgPort?: number }>({ mode: 'local' });

  useEffect(() => {
    window.electronAPI?.getDbConnectionConfig?.().then(setDbConfig).catch(() => {});
  }, []);

  const { data: health, refetch: refetchHealth } = useQuery({
    queryKey: ['db-health'],
    queryFn: async () => (await apiClient.get('/database/health')).data.data,
  });

  const { data: backups = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['db-backups'],
    queryFn: async () => (await apiClient.get('/database/backups')).data.data,
  });

  const backupMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/database/backup', { notes: 'Manual desktop backup' })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['db-backups'] });
      showToast('Database backup created successfully.', 'success');
    },
    onError: (err: any) => showToast(err?.response?.data?.message || 'Backup failed.', 'error'),
  });

  const restoreMutation = useMutation({
    mutationFn: async (backupIdOrPath: string) =>
      (await apiClient.post('/database/restore', { backupIdOrPath })).data.data,
    onSuccess: () => {
      setRestoreConfirmId(null);
      qc.invalidateQueries();
      showToast('Database restored successfully.', 'success');
    },
    onError: (err: any) => {
      setRestoreConfirmId(null);
      showToast(err?.response?.data?.message || 'Restore failed.', 'error');
    },
  });

  const columns: DataColumn<any>[] = [
    { id: 'fileName', label: 'Backup File', sortable: true, sortValue: (b) => b.fileName, exportValue: (b) => b.fileName, render: (b) => <Typography variant="body2" fontWeight={600}>{b.fileName}</Typography> },
    { id: 'backupType', label: 'Type', exportValue: (b) => b.backupType, render: (b) => <Chip size="small" label={b.backupType} variant="outlined" /> },
    { id: 'sizeBytes', label: 'Size', align: 'right', exportValue: (b) => (b.sizeBytes ? `${(Number(b.sizeBytes) / 1024).toFixed(1)} KB` : '-'), render: (b) => <span className="tabular-nums">{b.sizeBytes ? `${(Number(b.sizeBytes) / 1024).toFixed(1)} KB` : '-'}</span> },
    { id: 'status', label: 'Status', exportValue: (b) => b.status, render: (b) => <Chip size="small" label={b.status} color={b.status === 'SUCCESS' ? 'success' : 'error'} /> },
    { id: 'createdAt', label: 'Created At', sortable: true, sortValue: (b) => new Date(b.createdAt).getTime(), exportValue: (b) => new Date(b.createdAt).toLocaleString('en-IN'), render: (b) => new Date(b.createdAt).toLocaleString('en-IN') },
    {
      id: 'restore',
      label: 'Restore',
      align: 'right',
      render: (b) => (
        <Button size="small" variant="outlined" startIcon={<RotateCcw size={14} />} onClick={() => setRestoreConfirmId(b.id)}>
          Restore
        </Button>
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Backup & Restore"
        subtitle="Protect your invoices, stock, customer ledgers, and repair jobs with one-click local backups"
        actions={
          <>
            {window.electronAPI?.selectBackupFile && (
              <Button
                variant="outlined"
                startIcon={<RotateCcw size={16} />}
                onClick={async () => {
                  const filePath = await window.electronAPI!.selectBackupFile();
                  if (filePath) setRestoreConfirmId(filePath);
                }}
              >
                Restore from File...
              </Button>
            )}
            <Button
              variant="contained"
              startIcon={backupMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <Database size={16} />}
              onClick={() => backupMutation.mutate()}
              disabled={backupMutation.isPending}
            >
              {backupMutation.isPending ? 'Backing Up...' : 'Create Backup Now'}
            </Button>
          </>
        }
      />

      <GlassCard sx={{ p: 2.5 }}>
        <Grid container spacing={2.5} alignItems="center">
          <Grid size={{ xs: 12, md: 3 }} sx={{ display: { xs: 'none', md: 'flex' }, justifyContent: 'center' }}>
            <Illustration name="backup" maxWidth={160} height={115} />
          </Grid>
          <Grid size={{ xs: 12, md: 9 }}>
            <Stack spacing={1.5}>
              <Alert
                severity={health?.connected ? 'success' : 'error'}
                icon={<ShieldCheck size={20} />}
                action={
                  <Button size="small" color="inherit" startIcon={<RefreshCw size={14} />} onClick={() => refetchHealth()}>
                    Check Health
                  </Button>
                }
              >
                <Typography variant="body2">
                  Database Status: <strong>{health?.connected ? 'Healthy & Connected' : 'Connection Issue'}</strong>
                  {health?.latencyMs !== undefined ? ` • Response ${health.latencyMs} ms` : ''}
                  {dbConfig.mode ? ` • Mode: ${dbConfig.mode === 'remote' ? 'Cloud / Remote' : 'Local Safe Storage'}` : ''}
                </Typography>
              </Alert>
              <Typography variant="body2" color="text.secondary">
                Backups preserve every invoice, product, IMEI, customer balance, repair job, and setting. Always keep a copy on an external USB or cloud drive for disaster recovery.
              </Typography>
              <LocalDbConnectCard />
            </Stack>
          </Grid>
        </Grid>
      </GlassCard>

      <DataTable
        rows={backups}
        columns={columns}
        getRowId={(b) => b.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchPlaceholder="Search backup files..."
        searchKeys={(b) => `${b.fileName} ${b.backupType} ${b.status}`}
        emptyIllustration="backup"
        emptyTitle="No backups created yet"
        emptyDescription="Create your first local backup snapshot so your shop records are always safe."
        emptyActionLabel="Create Backup Now"
        onEmptyAction={() => backupMutation.mutate()}
      />

      <Dialog open={Boolean(restoreConfirmId)} onClose={() => setRestoreConfirmId(null)}>
        <DialogTitle>Confirm Database Restore</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Restoring from a backup replaces current records with the snapshot from that backup file. Are you sure you want to continue?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRestoreConfirmId(null)}>Cancel</Button>
          <Button
            color="warning"
            variant="contained"
            disabled={restoreMutation.isPending}
            onClick={() => restoreConfirmId && restoreMutation.mutate(restoreConfirmId)}
          >
            {restoreMutation.isPending ? 'Restoring...' : 'Yes, Restore Data'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
