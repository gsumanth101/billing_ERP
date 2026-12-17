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
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { apiClient } from '../api/client';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { usePagination } from '../hooks/usePagination';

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

  const { data: backups = [], isLoading } = useQuery({
    queryKey: ['db-backups'],
    queryFn: async () => (await apiClient.get('/database/backups')).data.data,
  });

  const pag = usePagination<any>(backups, 25);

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

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={2}>
        <Box>
          <Typography variant="h4">Backup &amp; Restore</Typography>
          <Typography variant="body2" color="text.secondary">
            Protect your shop billing, stock, customer, and service records with one-click backups
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.25}>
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
        </Stack>
      </Stack>

      <GlassCard sx={{ p: 2.5 }}>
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
      </GlassCard>

      <GlassCard sx={{ p: 2.5 }}>
        <Typography variant="h6" mb={1.5}>
          Backup History
        </Typography>
        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Backup File</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Size</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Created At</TableCell>
                <TableCell align="right">Restore</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} align="center">Loading backups...</TableCell>
                </TableRow>
              ) : pag.pagedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center">No backups created yet. Click &quot;Create Backup Now&quot; above.</TableCell>
                </TableRow>
              ) : (
                pag.pagedRows.map((b: any) => (
                  <TableRow key={b.id} hover>
                    <TableCell>{b.fileName}</TableCell>
                    <TableCell>{b.backupType}</TableCell>
                    <TableCell className="tabular-nums">
                      {b.sizeBytes ? `${(Number(b.sizeBytes) / 1024).toFixed(1)} KB` : '-'}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={b.status}
                        color={b.status === 'SUCCESS' ? 'success' : 'error'}
                      />
                    </TableCell>
                    <TableCell>{new Date(b.createdAt).toLocaleString('en-IN')}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<RotateCcw size={14} />}
                        onClick={() => setRestoreConfirmId(b.id)}
                      >
                        Restore
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={pag.totalCount}
          page={pag.page}
          rowsPerPage={pag.rowsPerPage}
          onPageChange={pag.onPageChange}
          onRowsPerPageChange={pag.onRowsPerPageChange}
        />
      </GlassCard>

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
