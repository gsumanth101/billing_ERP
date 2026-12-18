import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid2 as Grid,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, DownloadCloud, Mail, RefreshCw, RotateCcw, Save, Send, Upload } from 'lucide-react';
import {
  DEFAULT_EMAIL_CONFIG,
  DEFAULT_INVOICE_TEMPLATE_CONFIG,
  EmailConfig,
  INDIAN_STATES,
  InvoiceTemplateConfig,
  collapseWhitespace,
  formatGstinInput,
  formatPhoneInput,
  validateEmail,
  validateGstin,
  validatePhone,
} from '@mobileshop/shared';
import { apiClient, resolveAssetUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { NumberField } from '../components/NumberField';
import { InvoiceDesigner } from '../components/InvoiceDesigner';
import { PageHeader } from '../components/PageHeader';
import { LocalDbConnectCard } from '../components/LocalDbConnectCard';
import { useShortcutListener } from '../utils/shortcuts';

export const SettingsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const {
    settings,
    setSettings,
    themeMode,
    setThemeMode,
    preferences,
    updatePreferences,
    setOnboardingDismissed,
  } = useAppStore();

  const [tab, setTab] = useState(0);
  const [form, setForm] = useState<any>(settings || {});
  const [templateCfg, setTemplateCfg] = useState<InvoiceTemplateConfig>(
    settings?.invoiceTemplateConfig || DEFAULT_INVOICE_TEMPLATE_CONFIG
  );
  const [emailCfg, setEmailCfg] = useState<EmailConfig>(
    settings?.emailConfig || DEFAULT_EMAIL_CONFIG
  );
  const [testEmailTo, setTestEmailTo] = useState('');

  const [printers, setPrinters] = useState<Array<{ name: string; isDefault: boolean }>>([]);
  const [dbConfig, setDbConfig] = useState<{ mode: 'local' | 'remote'; remoteUrl: string; pgStatus?: string; pgPort?: number }>({
    mode: 'local',
    remoteUrl: '',
  });
  const [restoreConfirmId, setRestoreConfirmId] = useState<string | null>(null);
  const [newBranch, setNewBranch] = useState({ code: '', name: '', state: 'Karnataka' });
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm(settings);
      if (settings.invoiceTemplateConfig) setTemplateCfg(settings.invoiceTemplateConfig);
      if (settings.emailConfig) setEmailCfg(settings.emailConfig);
    }
  }, [settings]);

  useEffect(() => {
    if (window.electronAPI?.listPrinters) {
      window.electronAPI.listPrinters().then(setPrinters).catch(() => {});
    }
    if (window.electronAPI?.getDbConnectionConfig) {
      window.electronAPI
        .getDbConnectionConfig()
        .then((cfg) => setDbConfig({ mode: cfg.mode, remoteUrl: cfg.remoteUrl || '', pgStatus: cfg.pgStatus, pgPort: cfg.pgPort }))
        .catch(() => {});
    }
  }, []);

  const { data: dbHealth, refetch: refetchHealth } = useQuery({
    queryKey: ['db-health'],
    queryFn: async () => (await apiClient.get('/database/health')).data.data,
  });

  const { data: backups = [] } = useQuery({
    queryKey: ['db-backups'],
    queryFn: async () => (await apiClient.get('/database/backups')).data.data,
    enabled: tab === 4,
  });

  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: async () => (await apiClient.get('/branches')).data.data,
  });

  const saveSettingsMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        shopName: form.shopName,
        address: form.address,
        state: form.state,
        phone: form.phone,
        email: form.email,
        gstin: form.gstin,
        invoicePrefix: form.invoicePrefix,
        serviceInvoicePrefix: form.serviceInvoicePrefix,
        repairJobPrefix: form.repairJobPrefix,
        purchasePrefix: form.purchasePrefix,
        defaultTaxMode: form.defaultTaxMode,
        defaultSupplyType: form.defaultSupplyType,
        enableGst: form.enableGst,
        enableImeiTracking: form.enableImeiTracking,
        roundToNearestRupee: form.roundToNearestRupee,
        invoiceTerms: form.invoiceTerms,
        invoiceFooter: form.invoiceFooter,
        defaultPrinterName: form.defaultPrinterName || null,
        defaultPaperSize: form.defaultPaperSize,
        autoBackupEnabled: form.autoBackupEnabled,
        backupFrequencyHours: Number(form.backupFrequencyHours || 24),
        backupRetentionDays: Number(form.backupRetentionDays || 30),
        themeMode,
        invoiceTemplateConfig: templateCfg,
        emailConfig: emailCfg,
      };
      return (await apiClient.put('/settings', payload)).data.data;
    },
    onSuccess: (updated) => {
      setSettings(updated);
      qc.invalidateQueries({ queryKey: ['settings'] });
      showToast('All settings saved successfully.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  useShortcutListener(
    {
      save: () => {
        if (!saveSettingsMutation.isPending) saveSettingsMutation.mutate();
      },
    },
    [saveSettingsMutation.isPending]
  );

  const testEmailMutation = useMutation({
    mutationFn: async () => {
      await apiClient.put('/settings', { emailConfig: emailCfg });
      return (await apiClient.post('/settings/test-email', { toEmail: testEmailTo.trim() })).data.data;
    },
    onSuccess: () => showToast(`Test email sent to ${testEmailTo}!`, 'success'),
    onError: (err: any) => showToast(err.message, 'error'),
  });

  useShortcutListener(
    {
      save: () => {
        if (!saveSettingsMutation.isPending) saveSettingsMutation.mutate();
      },
    },
    [saveSettingsMutation.isPending]
  );

  const backupMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/database/backup', { notes: 'Manual user backup' })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['db-backups'] });
      showToast('Database backup created successfully!', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const restoreMutation = useMutation({
    mutationFn: async (backupIdOrPath: string) =>
      (await apiClient.post('/database/restore', { backupIdOrPath })).data.data,
    onSuccess: () => {
      setRestoreConfirmId(null);
      qc.invalidateQueries();
      showToast('Database restored successfully! Please verify data.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const createBranchMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/branches', newBranch)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['branches'] });
      setNewBranch({ code: '', name: '', state: 'Karnataka' });
      showToast('Branch added.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    const fd = new FormData();
    fd.append('logo', file);
    try {
      const res = await apiClient.post('/settings/logo', fd);
      setSettings(res.data.data);
      showToast('Shop logo uploaded and linked to invoices!', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="System Settings & Customizer"
        subtitle="Shop profile, logo, Invoice Designer, Email SMTP templates, printers, workspace personalization, and PostgreSQL backups"
        actions={
          <Button
            variant="contained"
            startIcon={saveSettingsMutation.isPending ? <CircularProgress size={16} color="inherit" /> : <Save size={17} />}
            onClick={() => saveSettingsMutation.mutate()}
            disabled={saveSettingsMutation.isPending}
          >
            {saveSettingsMutation.isPending ? 'Saving...' : 'Save Settings (Ctrl+S)'}
          </Button>
        }
      />

      <GlassCard sx={{ p: 2.5 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ mb: 2.5 }}>
          <Tab label="Shop & GST" />
          <Tab label="Invoice Designer" />
          <Tab label="Email Invoice (SMTP)" />
          <Tab label="Printers, Theme & Branches" />
          <Tab label="Database, Backup & Restore" />
          <Tab label="Personalization & Preferences" />
        </Tabs>

        {tab === 0 && (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Shop Name"
                value={form.shopName || ''}
                onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                onBlur={() => setForm((f: any) => ({ ...f, shopName: collapseWhitespace(f.shopName || '') }))}
                error={Boolean(form.shopName !== undefined && collapseWhitespace(form.shopName || '').length < 2)}
                required
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Contact Phone"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: formatPhoneInput(e.target.value) })}
                error={Boolean(form.phone && validatePhone(form.phone, false))}
                helperText={form.phone ? validatePhone(form.phone, false) || undefined : undefined}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField
                label="Email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value.trim() })}
                error={Boolean(form.email && validateEmail(form.email, false))}
                helperText={form.email ? validateEmail(form.email, false) || undefined : undefined}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField select label="Home State" value={form.state || 'Karnataka'} onChange={(e) => setForm({ ...form, state: e.target.value })} fullWidth>
                {INDIAN_STATES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField
                label="Address"
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                onBlur={() => setForm((f: any) => ({ ...f, address: collapseWhitespace(f.address || '') }))}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                label="GSTIN"
                value={form.gstin || ''}
                onChange={(e) => setForm({ ...form, gstin: formatGstinInput(e.target.value) })}
                error={Boolean(form.gstin && validateGstin(form.gstin, false))}
                helperText={form.gstin ? validateGstin(form.gstin, false) || undefined : undefined}
                fullWidth
              />
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField select label="Default Tax Mode" value={form.defaultTaxMode || 'INCLUSIVE'} onChange={(e) => setForm({ ...form, defaultTaxMode: e.target.value })} fullWidth>
                <MenuItem value="INCLUSIVE">Tax Inclusive</MenuItem>
                <MenuItem value="EXCLUSIVE">Tax Exclusive</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, sm: 4 }}>
              <TextField select label="Default Supply Type" value={form.defaultSupplyType || 'INTRA_STATE'} onChange={(e) => setForm({ ...form, defaultSupplyType: e.target.value })} fullWidth>
                <MenuItem value="INTRA_STATE">Intra-State (CGST + SGST)</MenuItem>
                <MenuItem value="INTER_STATE">Inter-State (IGST)</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField label="Invoice Prefix" value={form.invoicePrefix || 'INV'} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField label="Service Prefix" value={form.serviceInvoicePrefix || 'SRV'} onChange={(e) => setForm({ ...form, serviceInvoicePrefix: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField label="Repair Job Prefix" value={form.repairJobPrefix || 'JOB'} onChange={(e) => setForm({ ...form, repairJobPrefix: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 6, sm: 3 }}>
              <TextField label="Purchase Prefix" value={form.purchasePrefix || 'PUR'} onChange={(e) => setForm({ ...form, purchasePrefix: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField label="Invoice Terms & Conditions" value={form.invoiceTerms || ''} onChange={(e) => setForm({ ...form, invoiceTerms: e.target.value })} fullWidth multiline rows={2} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <Stack direction="row" spacing={3} alignItems="center" flexWrap="wrap">
                <FormControlLabel
                  control={<Switch checked={Boolean(form.enableGst)} onChange={(e) => setForm({ ...form, enableGst: e.target.checked })} />}
                  label="Enable GST"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.enableImeiTracking !== false}
                      onChange={(e) => setForm({ ...form, enableImeiTracking: e.target.checked })}
                    />
                  }
                  label="Require IMEI / Serial Numbers in Billing"
                />
                <FormControlLabel
                  control={<Switch checked={Boolean(form.roundToNearestRupee)} onChange={(e) => setForm({ ...form, roundToNearestRupee: e.target.checked })} />}
                  label="Round Invoice Total to Nearest Rupee"
                />
                <Stack direction="row" spacing={1.5} alignItems="center">
                  {settings?.logoUrl && (
                    <Box
                      component="img"
                      src={resolveAssetUrl(settings.logoUrl)}
                      alt="Shop Logo"
                      sx={{ width: 42, height: 42, borderRadius: 1.5, objectFit: 'contain', border: '1px solid', borderColor: 'divider' }}
                    />
                  )}
                  <Button
                    component="label"
                    variant="outlined"
                    startIcon={uploadingLogo ? <CircularProgress size={15} /> : <Upload size={15} />}
                    disabled={uploadingLogo}
                  >
                    {uploadingLogo ? 'Uploading...' : 'Upload Shop Logo'}
                    <input type="file" accept="image/*" hidden onChange={handleLogoUpload} />
                  </Button>
                </Stack>
              </Stack>
            </Grid>
          </Grid>
        )}

        {tab === 1 && (
          <InvoiceDesigner
            value={templateCfg}
            onChange={setTemplateCfg}
            onSave={() => saveSettingsMutation.mutate()}
            saving={saveSettingsMutation.isPending}
          />
        )}

        {tab === 2 && (
          <Stack spacing={2.5}>
            <Alert severity="info">
              Configure your SMTP server (Gmail App Password, Zoho, AWS SES, or custom SMTP) to email PDF invoices directly from POS and Invoices.
              Available template variables: <code>{'{{invoiceNumber}}'}</code>, <code>{'{{customerName}}'}</code>, <code>{'{{shopName}}'}</code>, <code>{'{{invoiceDate}}'}</code>, <code>{'{{grandTotal}}'}</code>, <code>{'{{balanceDue}}'}</code>, <code>{'{{currency}}'}</code>.
            </Alert>

            <Grid container spacing={2}>
              <Grid size={{ xs: 12 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={Boolean(emailCfg.enabled)}
                      onChange={(e) => setEmailCfg({ ...emailCfg, enabled: e.target.checked })}
                    />
                  }
                  label="Enable Invoice Emailing"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 5 }}>
                <TextField
                  label="SMTP Host"
                  placeholder="smtp.gmail.com"
                  value={emailCfg.smtpHost}
                  onChange={(e) => setEmailCfg({ ...emailCfg, smtpHost: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 3 }}>
                <NumberField
                  label="SMTP Port"
                  allowDecimal={false}
                  value={emailCfg.smtpPort}
                  onValueChange={(v) => setEmailCfg({ ...emailCfg, smtpPort: v })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 6, sm: 4 }} sx={{ display: 'flex', alignItems: 'center' }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={Boolean(emailCfg.smtpSecure)}
                      onChange={(e) => setEmailCfg({ ...emailCfg, smtpSecure: e.target.checked })}
                    />
                  }
                  label="Use SSL/TLS (Port 465)"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="SMTP Username"
                  placeholder="billing@yourshop.com"
                  value={emailCfg.smtpUser}
                  onChange={(e) => setEmailCfg({ ...emailCfg, smtpUser: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="SMTP Password / App Password"
                  type="password"
                  value={emailCfg.smtpPass || ''}
                  onChange={(e) => setEmailCfg({ ...emailCfg, smtpPass: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Sender Display Name"
                  placeholder="Apex Mobiles & Service"
                  value={emailCfg.fromName}
                  onChange={(e) => setEmailCfg({ ...emailCfg, fromName: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Sender From Email"
                  placeholder="billing@yourshop.com"
                  value={emailCfg.fromEmail}
                  onChange={(e) => setEmailCfg({ ...emailCfg, fromEmail: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField
                  label="Email Subject Format"
                  value={emailCfg.subjectTemplate}
                  onChange={(e) => setEmailCfg({ ...emailCfg, subjectTemplate: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField
                  label="Email Body Format"
                  value={emailCfg.bodyTemplate}
                  onChange={(e) => setEmailCfg({ ...emailCfg, bodyTemplate: e.target.value })}
                  fullWidth
                  multiline
                  rows={5}
                />
              </Grid>
            </Grid>

            <Divider />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
              <TextField
                size="small"
                label="Send Test Email To"
                placeholder="owner@example.com"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                sx={{ minWidth: 280 }}
              />
              <Button
                variant="outlined"
                startIcon={testEmailMutation.isPending ? <CircularProgress size={15} /> : <Send size={15} />}
                disabled={!testEmailTo.trim() || testEmailMutation.isPending}
                onClick={() => testEmailMutation.mutate()}
              >
                {testEmailMutation.isPending ? 'Sending...' : 'Save & Send Test Email'}
              </Button>
              <Button
                variant="contained"
                startIcon={<Mail size={15} />}
                onClick={() => saveSettingsMutation.mutate()}
                disabled={saveSettingsMutation.isPending}
              >
                Save Email Settings
              </Button>
            </Stack>
          </Stack>
        )}

        {tab === 3 && (
          <Stack spacing={3}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField select label="Default Paper Size" value={form.defaultPaperSize || '80mm'} onChange={(e) => setForm({ ...form, defaultPaperSize: e.target.value })} fullWidth>
                  <MenuItem value="58mm">58mm Thermal</MenuItem>
                  <MenuItem value="80mm">80mm Thermal</MenuItem>
                  <MenuItem value="A4">A4 Standard</MenuItem>
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField select label="Default System Printer" value={form.defaultPrinterName || ''} onChange={(e) => setForm({ ...form, defaultPrinterName: e.target.value })} fullWidth>
                  <MenuItem value="">System Default / Prompt</MenuItem>
                  {printers.map((p) => (
                    <MenuItem key={p.name} value={p.name}>{p.name} {p.isDefault ? '(Default)' : ''}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField select label="Appearance Theme" value={themeMode} onChange={(e) => setThemeMode(e.target.value as 'light' | 'dark')} fullWidth>
                  <MenuItem value="light">Light Glass Theme</MenuItem>
                  <MenuItem value="dark">Dark Glass Theme</MenuItem>
                </TextField>
              </Grid>
            </Grid>

            <Divider />

            <Box>
              <Typography variant="h6" mb={1.5}>Store Branches (Multi-Branch Ready)</Typography>
              <Stack direction="row" spacing={1.5} mb={2}>
                <TextField size="small" label="Code" placeholder="BR02" value={newBranch.code} onChange={(e) => setNewBranch({ ...newBranch, code: e.target.value })} />
                <TextField size="small" label="Branch Name" placeholder="City Center Branch" value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} />
                <TextField size="small" label="State" value={newBranch.state} onChange={(e) => setNewBranch({ ...newBranch, state: e.target.value })} />
                <Button variant="outlined" onClick={() => createBranchMutation.mutate()} disabled={!newBranch.code || !newBranch.name}>
                  Add Branch
                </Button>
              </Stack>
              <Stack direction="row" spacing={1} flexWrap="wrap">
                {branches.map((b: any) => (
                  <Chip key={b.id} label={`${b.code}: ${b.name}`} color={b.isDefault ? 'primary' : 'default'} />
                ))}
              </Stack>
            </Box>
          </Stack>
        )}

        {tab === 4 && (
          <Stack spacing={3}>
            <Alert severity={dbHealth?.connected ? 'success' : 'error'}>
              <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap">
                <Typography variant="body2">
                  PostgreSQL Status: <strong>{dbHealth?.connected ? 'Connected' : 'Disconnected'}</strong> ({dbHealth?.latencyMs ?? 0} ms)
                  {dbConfig.pgPort ? ` • Local Managed Port: ${dbConfig.pgPort}` : ''}
                </Typography>
                <Button size="small" startIcon={<RefreshCw size={14} />} onClick={() => refetchHealth()}>
                  Check Health
                </Button>
              </Stack>
            </Alert>

            {window.electronAPI && (
              <Box p={2} border="1px solid" borderColor="divider" borderRadius={2}>
                <Typography variant="subtitle2" mb={1.5}>Deployment Mode (Local vs Cloud PostgreSQL)</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                  <TextField
                    select
                    size="small"
                    label="Database Mode"
                    value={dbConfig.mode}
                    onChange={(e) => setDbConfig({ ...dbConfig, mode: e.target.value as 'local' | 'remote' })}
                    sx={{ minWidth: 220 }}
                  >
                    <MenuItem value="local">Local Managed PostgreSQL</MenuItem>
                    <MenuItem value="remote">Remote / Cloud PostgreSQL</MenuItem>
                  </TextField>
                  {dbConfig.mode === 'remote' && (
                    <TextField
                      size="small"
                      label="Remote PostgreSQL Connection String"
                      value={dbConfig.remoteUrl}
                      onChange={(e) => setDbConfig({ ...dbConfig, remoteUrl: e.target.value })}
                      fullWidth
                      placeholder="postgresql://user:pass@db.example.com:5432/mobileshop_erp"
                    />
                  )}
                  <Button
                    variant="outlined"
                    onClick={async () => {
                      const res = await window.electronAPI!.saveDbConnectionConfig({
                        mode: dbConfig.mode,
                        remoteUrl: dbConfig.remoteUrl,
                      });
                      showToast(
                        res.requiresRestart
                          ? 'Database configuration saved. Restart application to apply.'
                          : 'Database configuration saved.',
                        'info'
                      );
                    }}
                  >
                    Apply DB Config
                  </Button>
                </Stack>
              </Box>
            )}

            <LocalDbConnectCard />

            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
              <Stack direction="row" spacing={2} alignItems="center">
                <FormControlLabel
                  control={<Switch checked={Boolean(form.autoBackupEnabled)} onChange={(e) => setForm({ ...form, autoBackupEnabled: e.target.checked })} />}
                  label="Scheduled Automatic Backups"
                />
                <NumberField
                  size="small"
                  label="Every (Hours)"
                  allowDecimal={false}
                  value={form.backupFrequencyHours || 24}
                  onValueChange={(v) => setForm({ ...form, backupFrequencyHours: v })}
                  sx={{ width: 130 }}
                />
              </Stack>
              <Stack direction="row" spacing={1}>
                {window.electronAPI?.selectBackupFile && (
                  <Button
                    variant="outlined"
                    startIcon={<RotateCcw size={16} />}
                    onClick={async () => {
                      const path = await window.electronAPI!.selectBackupFile();
                      if (path) setRestoreConfirmId(path);
                    }}
                  >
                    Restore from File...
                  </Button>
                )}
                <Button
                  variant="contained"
                  startIcon={backupMutation.isPending ? <CircularProgress size={15} color="inherit" /> : <Database size={16} />}
                  onClick={() => backupMutation.mutate()}
                  disabled={backupMutation.isPending}
                >
                  {backupMutation.isPending ? 'Creating Backup...' : 'Create Manual Backup'}
                </Button>
              </Stack>
            </Stack>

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
                {backups.map((b: any) => (
                  <TableRow key={b.id}>
                    <TableCell>{b.fileName}</TableCell>
                    <TableCell><Chip size="small" label={b.backupType} variant="outlined" /></TableCell>
                    <TableCell>{(b.sizeBytes / 1024).toFixed(1)} KB</TableCell>
                    <TableCell><Chip size="small" label={b.status} color={b.status === 'SUCCESS' ? 'success' : 'error'} /></TableCell>
                    <TableCell>{new Date(b.createdAt).toLocaleString()}</TableCell>
                    <TableCell align="right">
                      {b.status === 'SUCCESS' && (
                        <Button size="small" color="warning" onClick={() => setRestoreConfirmId(b.id)}>
                          Restore
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {window.electronAPI?.checkForUpdates && (
              <Box>
                <Button
                  size="small"
                  startIcon={<DownloadCloud size={15} />}
                  onClick={async () => {
                    const res = await window.electronAPI!.checkForUpdates();
                    showToast(res.message || `Update check status: ${res.status}`, 'info');
                  }}
                >
                  Check for Application Updates
                </Button>
              </Box>
            )}
          </Stack>
        )}

        {tab === 5 && (
          <Stack spacing={3}>
            <Box>
              <Typography variant="h6" mb={0.5}>Workspace Personalization</Typography>
              <Typography variant="body2" color="text.secondary" mb={2}>
                Preferences are persisted locally across application restarts.
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    select
                    label="Theme Mode"
                    value={themeMode}
                    onChange={(e) => setThemeMode(e.target.value as 'light' | 'dark')}
                    fullWidth
                  >
                    <MenuItem value="light">Light Theme</MenuItem>
                    <MenuItem value="dark">Dark Theme</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    select
                    label="Sidebar Appearance"
                    value={preferences.sidebarStyle}
                    onChange={(e) => updatePreferences({ sidebarStyle: e.target.value as 'frosted' | 'solid' })}
                    fullWidth
                  >
                    <MenuItem value="frosted">Frosted Glass</MenuItem>
                    <MenuItem value="solid">Solid Crisp Panel</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    select
                    label="Table Row Density"
                    value={preferences.tableDensity}
                    onChange={(e) => updatePreferences({ tableDensity: e.target.value as 'comfortable' | 'compact' })}
                    fullWidth
                  >
                    <MenuItem value="comfortable">Comfortable</MenuItem>
                    <MenuItem value="compact">Compact High-Density</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    select
                    label="Default Dashboard Range"
                    value={preferences.defaultDateRange}
                    onChange={(e) => updatePreferences({ defaultDateRange: e.target.value as 'today' | 'week' | 'month' | 'year' })}
                    fullWidth
                  >
                    <MenuItem value="today">Today</MenuItem>
                    <MenuItem value="week">This Week</MenuItem>
                    <MenuItem value="month">This Month</MenuItem>
                    <MenuItem value="year">This Year</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    select
                    label="Date Format"
                    value={preferences.dateFormat}
                    onChange={(e) => updatePreferences({ dateFormat: e.target.value as 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' })}
                    fullWidth
                  >
                    <MenuItem value="DD/MM/YYYY">DD/MM/YYYY</MenuItem>
                    <MenuItem value="MM/DD/YYYY">MM/DD/YYYY</MenuItem>
                    <MenuItem value="YYYY-MM-DD">YYYY-MM-DD</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    label="Currency Symbol"
                    value={form.currencySymbol || '₹'}
                    onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
                    helperText="Click Save Settings above to persist shop currency"
                    fullWidth
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    select
                    label="Interface Language"
                    value={preferences.language}
                    onChange={(e) => updatePreferences({ language: e.target.value as 'en' })}
                    fullWidth
                  >
                    <MenuItem value="en">English (Default)</MenuItem>
                  </TextField>
                </Grid>
              </Grid>
            </Box>

            <Divider />

            <Box>
              <Typography variant="h6" mb={1}>Dashboard Widgets</Typography>
              <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
                <FormControlLabel
                  control={
                    <Switch
                      checked={preferences.dashboardWidgets.showKpis}
                      onChange={(e) => updatePreferences({ dashboardWidgets: { ...preferences.dashboardWidgets, showKpis: e.target.checked } })}
                    />
                  }
                  label="KPI Metric Cards"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={preferences.dashboardWidgets.showCharts}
                      onChange={(e) => updatePreferences({ dashboardWidgets: { ...preferences.dashboardWidgets, showCharts: e.target.checked } })}
                    />
                  }
                  label="Sales & Revenue Charts"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={preferences.dashboardWidgets.showStockMovement}
                      onChange={(e) => updatePreferences({ dashboardWidgets: { ...preferences.dashboardWidgets, showStockMovement: e.target.checked } })}
                    />
                  }
                  label="Stock Movement Overview"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={preferences.dashboardWidgets.showOperations}
                      onChange={(e) => updatePreferences({ dashboardWidgets: { ...preferences.dashboardWidgets, showOperations: e.target.checked } })}
                    />
                  }
                  label="Recent Invoices & Purchases"
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={preferences.dashboardWidgets.showInsights}
                      onChange={(e) => updatePreferences({ dashboardWidgets: { ...preferences.dashboardWidgets, showInsights: e.target.checked } })}
                    />
                  }
                  label="Alerts & Outstanding"
                />
              </Stack>
            </Box>

            <Divider />

            <Box>
              <Typography variant="h6" mb={0.5}>Getting Started Guide</Typography>
              <Typography variant="body2" color="text.secondary" mb={1.5}>
                Re-show the interactive shop setup checklist banner on the Dashboard.
              </Typography>
              <Button
                variant="outlined"
                onClick={() => {
                  setOnboardingDismissed(false);
                  showToast('Onboarding checklist restored on Dashboard.', 'success');
                }}
              >
                Show Onboarding Checklist on Dashboard
              </Button>
            </Box>
          </Stack>
        )}
      </GlassCard>

      <ConfirmDialog
        open={Boolean(restoreConfirmId)}
        title="Restore Database?"
        message="Restoring from a backup will overwrite current database records. An automatic pre-restore safety backup will be created first."
        confirmLabel="Yes, Restore Database"
        confirmColor="warning"
        loading={restoreMutation.isPending}
        onConfirm={() => restoreConfirmId && restoreMutation.mutate(restoreConfirmId)}
        onClose={() => setRestoreConfirmId(null)}
      />
    </Stack>
  );
};
