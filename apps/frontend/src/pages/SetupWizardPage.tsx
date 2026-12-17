import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  Grid2 as Grid,
  MenuItem,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { Smartphone } from 'lucide-react';
import { INDIAN_STATES } from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';

export const SetupWizardPage: React.FC<{ onCompleted: () => void }> = ({ onCompleted }) => {
  const setAuth = useAppStore((s) => s.setAuth);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
  });

  const handleFinish = async () => {
    setError('');
    if (form.adminPassword.length < 6) {
      setError('Administrator password must be at least 6 characters.');
      return;
    }
    if (form.adminPassword !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.post('/setup/initialize', form);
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
      <GlassCard sx={{ p: 4, width: '100%', maxWidth: 680 }}>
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
                First-Launch Store & Local Database Setup
              </Typography>
            </Box>
          </Stack>

          <Stepper activeStep={step}>
            <Step><StepLabel>Store Details</StepLabel></Step>
            <Step><StepLabel>GST & Billing</StepLabel></Step>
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
                  fullWidth
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Contact Phone"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  fullWidth
                />
              </Grid>
              <Grid size={{ xs: 12 }}>
                <TextField
                  label="Store Address"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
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
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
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
                  fullWidth
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Admin Username"
                  value={form.adminUsername}
                  onChange={(e) => setForm({ ...form, adminUsername: e.target.value })}
                  fullWidth
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Password"
                  type="password"
                  value={form.adminPassword}
                  onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                  fullWidth
                  required
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  label="Confirm Password"
                  type="password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  fullWidth
                  required
                />
              </Grid>
            </Grid>
          )}

          <Stack direction="row" justifyContent="space-between" pt={1}>
            <Button disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
              Back
            </Button>
            {step < 2 ? (
              <Button variant="contained" onClick={() => setStep((s) => s + 1)}>
                Next
              </Button>
            ) : (
              <Button variant="contained" onClick={handleFinish} disabled={loading}>
                {loading ? 'Initializing Store...' : 'Complete Setup'}
              </Button>
            )}
          </Stack>
        </Stack>
      </GlassCard>
    </Box>
  );
};
