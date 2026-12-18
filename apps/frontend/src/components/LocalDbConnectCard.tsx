import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  Typography,
} from '@mui/material';
import { Copy, Database, Eye, EyeOff, Terminal } from 'lucide-react';
import { useToast } from './ToastProvider';

export const LocalDbConnectCard: React.FC = () => {
  const { showToast } = useToast();
  const [creds, setCreds] = useState<{
    host: string;
    port: number;
    database: string;
    username: string;
    password: string;
    dataDir: string;
    connectionUri: string;
  } | null>(null);
  const [showSecret, setShowSecret] = useState(false);

  const loadCreds = async () => {
    if (creds) {
      setShowSecret((s) => !s);
      return;
    }
    try {
      const data = await window.electronAPI?.getDbCredentials?.();
      if (data) {
        setCreds(data);
        setShowSecret(true);
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to read local database credentials.', 'error');
    }
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      showToast(`${label} copied to clipboard.`, 'success');
    } catch {
      showToast('Copy failed. Reveal details and copy manually.', 'warning');
    }
  };

  return (
    <Box p={2} border="1px solid" borderColor="divider" borderRadius={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} gap={1.5}>
        <Box>
          <Stack direction="row" spacing={1} alignItems="center">
            <Database size={17} />
            <Typography variant="subtitle2">Open Local PostgreSQL Database (pgAdmin, DBeaver, psql)</Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" display="block" mt={0.25}>
            Connect desktop DB tools directly to your locally managed PostgreSQL instance while the app is running.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {window.electronAPI?.getDbCredentials && (
            <Button
              size="small"
              variant="outlined"
              startIcon={showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
              onClick={loadCreds}
            >
              {showSecret ? 'Hide Credentials' : 'Show DB Credentials'}
            </Button>
          )}
          {window.electronAPI?.openPsqlShell && (
            <Button
              size="small"
              variant="contained"
              startIcon={<Terminal size={15} />}
              onClick={async () => {
                const res = await window.electronAPI!.openPsqlShell!();
                if (!res.ok) showToast(res.message || 'Could not launch psql.', 'error');
                else showToast('Opened interactive PostgreSQL (psql) terminal.', 'info');
              }}
            >
              Open psql Shell
            </Button>
          )}
        </Stack>
      </Stack>

      {!window.electronAPI?.getDbCredentials && (
        <Alert severity="info" sx={{ mt: 1.5 }}>
          <Typography variant="caption">
            Desktop DB shell tools are available when running inside the installed Windows application. Default local port: <code>127.0.0.1:5433</code>, database: <code>mobileshop_erp</code>.
          </Typography>
        </Alert>
      )}

      {creds && showSecret && (
        <Box sx={{ mt: 1.75, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap mb={1.25}>
            <Chip size="small" label={`Host: ${creds.host}`} variant="outlined" />
            <Chip size="small" label={`Port: ${creds.port}`} variant="outlined" />
            <Chip size="small" label={`Database: ${creds.database}`} variant="outlined" />
            <Chip size="small" label={`User: ${creds.username}`} variant="outlined" />
            <Chip size="small" label={`Password: ${creds.password}`} color="warning" variant="outlined" />
          </Stack>
          <Typography variant="caption" color="text.secondary" display="block" mb={1}>
            Data Folder: <code>{creds.dataDir}</code>
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Button size="small" variant="outlined" startIcon={<Copy size={14} />} onClick={() => copyText(creds.connectionUri, 'PostgreSQL URI')}>
              Copy Connection URI
            </Button>
            <Button size="small" variant="outlined" startIcon={<Copy size={14} />} onClick={() => copyText(creds.password, 'Database Password')}>
              Copy Password
            </Button>
          </Stack>
        </Box>
      )}
    </Box>
  );
};
