import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  Grid2 as Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { Eye, EyeOff, RefreshCw, Smartphone } from 'lucide-react';
import {
  INDIAN_STATES,
  collapseWhitespace,
  formatGstinInput,
  formatPhoneInput,
  formatUsernameInput,
  validateEmail,
  validateGstin,
  validatePassword,
  validatePhone,
  validateUsername,
} from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { Illustration } from '../components/Illustration';

function generateDefaultRecoveryKey(): string {
  const part = () => Math.random().toString(36).slice(2, 6).toUpperCase();
  return `MS-${part()}-${part()}`;
}

export const SetupWizardPage: React.FC<{ onCompleted: () => void }> = ({ onCompleted }) => {
  const setAuth = useAppStore((s) => s.setAuth);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [stepTried, setStepTried] = useState<Record<number, boolean>>({});
  const defaultRecovery = useMemo(() => generateDefaultRecoveryKey(), []);

  const [form, setForm] = useState({
    shopName: 'My Mobile & Electronics Store',
    phone: '',
    email: '',
    address: '',
    state: 'Karnataka',
    gstin: '',
    enableGst: true,
    defaultTaxMode: 'INCLUSIVE' as 'INCLUSIVE' | 'EXCLUSIVE',
    defaultPaperSize: '80mm' as '58mm' | '80mm' | 'A4',
    adminFullName: 'Store Administrator',
    adminUsername: 'admin',
    adminPassword: '',
    confirmPassword: '',
    recoveryKey: defaultRecovery,
  });

  const phoneErr = form.phone ? validatePhone(form.phone, false) : '';
  const emailErr = form.email ? validateEmail(form.email, false) : '';
  const gstinErr = form.gstin ? validateGstin(form.gstin, false) : '';
  const shopNameErr =
    stepTried[0] && collapseWhitespace(form.shopName).length < 2
      ? 'Shop / Business Name must be at least 2 characters.'
      : '';
  const fullNameErr =
    stepTried[2] && collapseWhitespace(form.adminFullName).length < 2
      ? 'Admin Full Name must be at least 2 characters.'
      : '';
  const usernameErr = stepTried[2] || form.adminUsername ? validateUsername(form.adminUsername) : '';
  const passwordErr = stepTried[2] || form.adminPassword ? validatePassword(form.adminPassword, 6) : '';
  const confirmErr =
    (stepTried[2] || form.confirmPassword) && form.confirmPassword !== form.adminPassword
      ? 'Passwords do not match.'
      : '';
  const recoveryErr =
    form.recoveryKey.trim().length > 0 && form.recoveryKey.trim().length < 6
      ? 'Recovery Key must be at least 6 characters.'
      : '';

  const handleNext = () => {
    setError('');
    setStepTried((prev) => ({ ...prev, [step]: true }));

    if (step === 0) {
      if (collapseWhitespace(form.shopName).length < 2) {
        setError('Please enter your Shop / Business Name.');
        return;
      }
      if (phoneErr || emailErr) {
        setError(phoneErr || emailErr);
        return;
      }
    }

    if (step === 1 && gstinErr) {
      setError(gstinErr);
      return;
    }

    setStep((s) => s + 1);
  };

  const handleFinish = async () => {
    setError('');
    setStepTried((prev) => ({ ...prev, 2: true }));

    if (collapseWhitespace(form.adminFullName).length < 2) {
      setError('Administrator full name must be at least 2 characters.');
      return;
    }
    const uErr = validateUsername(form.adminUsername);
    if (uErr) {
      setError(uErr);
      return;
    }
    const pErr = validatePassword(form.adminPassword, 6);
    if (pErr) {
      setError(pErr);
      return;
    }
    if (form.adminPassword !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (recoveryErr) {
      setError(recoveryErr);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...form,
        shopName: collapseWhitespace(form.shopName),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        gstin: formatGstinInput(form.gstin),
        adminFullName: collapseWhitespace(form.adminFullName),
        adminUsername: formatUsernameInput(form.adminUsername),
        recoveryKey: form.recoveryKey.trim().toUpperCase(),
      };
      const res = await apiClient.post('/setup/initialize', payload);
      setAuth(res.data.data.token, res.data.data.user);
      onCompleted();
    } catch (err: any) {
      setError(err.message || 'Setup failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}>
      <GlassCard sx={{ p: { xs: 3, md: 4 }, width: '100%', maxWidth: 920 }}>
        <Grid container spacing={4} alignItems="center">
          <Grid size={{ xs: 12, md: 4.5 }} sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 1.5 }}>
            <Illustration
              name={step === 0 ? 'welcome' : step === 1 ? 'settings' : 'employees'}
              maxWidth={250}
              height={190}
            />
            <Typography variant="h6" fontWeight={700}>
              {step === 0 ? 'Set up your store' : step === 1 ? 'Tax & invoice defaults' : 'Create your owner login'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {step === 0
                ? 'Your shop details appear on printed tax invoices, service receipts, and reports.'
                : step === 1
                  ? 'You can fine-tune GST rates, invoice templates, and thermal printers anytime in Settings.'
                  : 'Protect billing, margins, and backups with your owner password and offline recovery key.'}
            </Typography>
          </Grid>
          <Grid size={{ xs: 12, md: 7.5 }}>
            <Stack spacing={3}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: 2.5,
                    background: 'linear-gradient(135deg, #2563EB, #0EA5E9)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Smartphone size={24} />
                </Box>
                <Box>
                  <Typography variant="h5">Welcome to MobileShop ERP</Typography>
                  <Typography variant="body2" color="text.secondary">
                    First-Launch Store &amp; Local Database Setup
                  </Typography>
                </Box>
              </Stack>

              <Stepper activeStep={step}>
                <Step><StepLabel>Store Details</StepLabel></Step>
                <Step><StepLabel>GST &amp; Billing</StepLabel></Step>
                <Step><StepLabel>Admin Account</StepLabel></Step>
              </Stepper>

              {error && <Alert severity="error">{error}</Alert>}

              {step === 0 && (
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Shop / Business Name"
                      value={form.shopName}
                      onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                      onBlur={() => setForm((f) => ({ ...f, shopName: collapseWhitespace(f.shopName) }))}
                      error={Boolean(shopNameErr)}
                      helperText={shopNameErr || undefined}
                      fullWidth
                      required
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Contact Phone"
                      placeholder="e.g. +91 9876543210"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: formatPhoneInput(e.target.value) })}
                      error={Boolean(phoneErr)}
                      helperText={phoneErr || undefined}
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Email"
                      placeholder="e.g. billing@myshop.com"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value.trim() })}
                      error={Boolean(emailErr)}
                      helperText={emailErr || undefined}
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Store Address"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      onBlur={() => setForm((f) => ({ ...f, address: collapseWhitespace(f.address) }))}
                      fullWidth
                      multiline
                      rows={2}
                    />
                  </Grid>
                </Grid>
              )}

              {step === 1 && (
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      select
                      label="Home State (Place of Supply)"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      fullWidth
                    >
                      {INDIAN_STATES.map((st) => (
                        <MenuItem key={st} value={st}>{st}</MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="GSTIN (Optional)"
                      placeholder="e.g. 29ABCDE1234F1Z5"
                      value={form.gstin}
                      onChange={(e) => setForm({ ...form, gstin: formatGstinInput(e.target.value) })}
                      error={Boolean(gstinErr)}
                      helperText={gstinErr || '15-character GST Identification Number'}
                      fullWidth
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      select
                      label="Tax Pricing Mode"
                      value={form.defaultTaxMode}
                      onChange={(e) => setForm({ ...form, defaultTaxMode: e.target.value as 'INCLUSIVE' | 'EXCLUSIVE' })}
                      fullWidth
                    >
                      <MenuItem value="INCLUSIVE">Tax Inclusive (MRP includes GST)</MenuItem>
                      <MenuItem value="EXCLUSIVE">Tax Exclusive (GST added on top)</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      select
                      label="Default Bill Paper Size"
                      value={form.defaultPaperSize}
                      onChange={(e) => setForm({ ...form, defaultPaperSize: e.target.value as '58mm' | '80mm' | 'A4' })}
                      fullWidth
                    >
                      <MenuItem value="58mm">58mm Thermal Receipt</MenuItem>
                      <MenuItem value="80mm">80mm Thermal Receipt</MenuItem>
                      <MenuItem value="A4">A4 Tax Invoice</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={form.enableGst}
                          onChange={(e) => setForm({ ...form, enableGst: e.target.checked })}
                        />
                      }
                      label="Enable GST Calculations (CGST/SGST/IGST)"
                    />
                  </Grid>
                </Grid>
              )}

              {step === 2 && (
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Admin Full Name"
                      value={form.adminFullName}
                      onChange={(e) => setForm({ ...form, adminFullName: e.target.value })}
                      onBlur={() => setForm((f) => ({ ...f, adminFullName: collapseWhitespace(f.adminFullName) }))}
                      error={Boolean(fullNameErr)}
                      helperText={fullNameErr || undefined}
                      fullWidth
                      required
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Admin Username"
                      value={form.adminUsername}
                      onChange={(e) => setForm({ ...form, adminUsername: formatUsernameInput(e.target.value) })}
                      error={Boolean(usernameErr)}
                      helperText={usernameErr || 'Lowercase letters, digits, ., _, -'}
                      fullWidth
                      required
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.adminPassword}
                      onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                      error={Boolean(passwordErr)}
                      helperText={passwordErr || 'Minimum 6 characters'}
                      fullWidth
                      required
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              onClick={() => setShowPassword((s) => !s)}
                              edge="end"
                              size="small"
                            >
                              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      label="Confirm Password"
                      type={showPassword ? 'text' : 'password'}
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      error={Boolean(confirmErr)}
                      helperText={confirmErr || undefined}
                      fullWidth
                      required
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      label="Account Recovery Key (Save for Forgot Password)"
                      value={form.recoveryKey}
                      onChange={(e) => setForm({ ...form, recoveryKey: e.target.value.toUpperCase() })}
                      error={Boolean(recoveryErr)}
                      helperText={
                        recoveryErr ||
                        'Write down this Recovery Key — use it on the Sign In screen if you ever forget your password offline.'
                      }
                      fullWidth
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              title="Generate new recovery key"
                              onClick={() => setForm((f) => ({ ...f, recoveryKey: generateDefaultRecoveryKey() }))}
                            >
                              <RefreshCw size={15} />
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                    />
                  </Grid>
                </Grid>
              )}

              <Stack direction="row" justifyContent="space-between" pt={1}>
                <Button disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
                  Back
                </Button>
                {step < 2 ? (
                  <Button variant="contained" onClick={handleNext}>
                    Next
                  </Button>
                ) : (
                  <Button variant="contained" onClick={handleFinish} disabled={loading}>
                    {loading ? 'Initializing Store...' : 'Complete Setup & Launch'}
                  </Button>
                )}
              </Stack>
            </Stack>
          </Grid>
        </Grid>
      </GlassCard>
    </Box>
  );
};
