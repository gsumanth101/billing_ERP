import React, { useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  FormControlLabel,
  Grid2 as Grid,
  MenuItem,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { Save } from 'lucide-react';
import { DEFAULT_INVOICE_TEMPLATE_CONFIG, InvoiceTemplateConfig } from '@mobileshop/shared';
import { InvoiceSheet } from './InvoicePreviewDialog';

const SAMPLE_INVOICE = {
  invoiceNumber: 'INV-2026-0042',
  invoiceDate: new Date().toISOString(),
  isGst: true,
  paymentStatus: 'PAID',
  subtotal: 76399,
  totalDiscount: 500,
  cgstTotal: 5796,
  sgstTotal: 5796,
  igstTotal: 0,
  grandTotal: 75899,
  paidAmount: 75899,
  balanceDue: 0,
  customer: {
    name: 'Aarav Patel',
    mobile: '9876543210',
    gstin: '29ABCDE1234F1Z5',
    address: 'MG Road, Indiranagar, Bengaluru',
  },
  items: [
    {
      id: '1',
      itemName: 'Apple iPhone 16 128GB Black',
      hsnSacCode: '85171300',
      quantity: 1,
      unitPrice: 74900,
      lineTotal: 74900,
      imeiSnapshot: '356938035643801',
    },
    {
      id: '2',
      itemName: 'Anker 30W USB-C GaN Charger',
      hsnSacCode: '85044090',
      quantity: 1,
      unitPrice: 1499,
      lineTotal: 1499,
      imeiSnapshot: null,
    },
  ],
};

const COLOR_SWATCHES = ['#0F172A', '#4F46E5', '#2563EB', '#0891B2', '#059669', '#7C3AED', '#DC2626'];

export const InvoiceDesigner: React.FC<{
  value: InvoiceTemplateConfig;
  onChange: (next: InvoiceTemplateConfig) => void;
  onSave: () => void;
  saving?: boolean;
}> = ({ value, onChange, onSave, saving }) => {
  const [previewPaper, setPreviewPaper] = useState<'58mm' | '80mm' | 'A4'>('A4');
  const tpl = { ...DEFAULT_INVOICE_TEMPLATE_CONFIG, ...value };

  const set = <K extends keyof InvoiceTemplateConfig>(key: K, val: InvoiceTemplateConfig[K]) => {
    onChange({ ...tpl, [key]: val });
  };

  return (
    <Grid container spacing={3}>
      <Grid size={{ xs: 12, lg: 5 }}>
        <Stack spacing={2}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="h6">Design Your Invoice</Typography>
            <Button
              variant="contained"
              size="small"
              startIcon={saving ? <CircularProgress size={14} color="inherit" /> : <Save size={15} />}
              onClick={onSave}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Design'}
            </Button>
          </Stack>

          <Box>
            <Typography variant="caption" fontWeight={600} color="text.secondary" display="block" mb={0.75}>
              Theme Accent Color
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              {COLOR_SWATCHES.map((c) => (
                <Box
                  key={c}
                  onClick={() => set('accentColor', c)}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    bgcolor: c,
                    cursor: 'pointer',
                    border: tpl.accentColor === c ? '3px solid #94A3B8' : '2px solid transparent',
                    transform: tpl.accentColor === c ? 'scale(1.12)' : 'scale(1)',
                    transition: 'all 120ms ease',
                  }}
                />
              ))}
              <TextField
                size="small"
                type="color"
                value={tpl.accentColor}
                onChange={(e) => set('accentColor', e.target.value)}
                sx={{ width: 52 }}
              />
            </Stack>
          </Box>

          <Stack direction="row" spacing={2}>
            <TextField
              select
              size="small"
              label="Header Style"
              value={tpl.headerStyle}
              onChange={(e) => set('headerStyle', e.target.value as any)}
              fullWidth
            >
              <MenuItem value="modern">Modern Accent Bar</MenuItem>
              <MenuItem value="classic">Classic Clean</MenuItem>
              <MenuItem value="minimal">Minimal Compact</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Font Size"
              value={tpl.fontScale}
              onChange={(e) => set('fontScale', e.target.value as any)}
              fullWidth
            >
              <MenuItem value="compact">Compact</MenuItem>
              <MenuItem value="normal">Normal</MenuItem>
              <MenuItem value="large">Large</MenuItem>
            </TextField>
          </Stack>

          <TextField
            size="small"
            label="Custom Header Tagline (Optional)"
            placeholder="e.g. Authorized Multi-Brand Smartphone & Repair Studio"
            value={tpl.headerNote}
            onChange={(e) => set('headerNote', e.target.value)}
            fullWidth
          />

          <TextField
            size="small"
            label="Custom Footer Message"
            placeholder="Thank you for shopping with us!"
            value={tpl.footerNote}
            onChange={(e) => set('footerNote', e.target.value)}
            fullWidth
          />

          <Grid container spacing={0.5}>
            {[
              ['showLogo', 'Show Shop Logo'],
              ['showGstin', 'Show GSTIN'],
              ['showHsn', 'Show HSN / SAC'],
              ['showImei', 'Show IMEI / Serial'],
              ['showDiscount', 'Show Discounts'],
              ['showCustomerAddress', 'Show Customer Address'],
              ['showTerms', 'Show Terms & Conditions'],
              ['showSignature', 'Show Signature Box (A4)'],
            ].map(([key, label]) => (
              <Grid key={key} size={{ xs: 6 }}>
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={Boolean(tpl[key as keyof InvoiceTemplateConfig])}
                      onChange={(e) => set(key as keyof InvoiceTemplateConfig, e.target.checked as any)}
                    />
                  }
                  label={<Typography variant="caption">{label}</Typography>}
                />
              </Grid>
            ))}
          </Grid>
        </Stack>
      </Grid>

      <Grid size={{ xs: 12, lg: 7 }}>
        <Stack spacing={1.5}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="subtitle2" color="text.secondary">
              Live Template Preview (Matches Printed & Emailed PDF)
            </Typography>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={previewPaper}
              onChange={(_, v) => v && setPreviewPaper(v)}
            >
              <ToggleButton value="58mm">58mm</ToggleButton>
              <ToggleButton value="80mm">80mm</ToggleButton>
              <ToggleButton value="A4">A4</ToggleButton>
            </ToggleButtonGroup>
          </Stack>
          <Box
            sx={{
              p: 2,
              borderRadius: 2.5,
              bgcolor: 'action.hover',
              maxHeight: 540,
              overflowY: 'auto',
            }}
          >
            <InvoiceSheet invoice={SAMPLE_INVOICE} paperSize={previewPaper} templateOverride={tpl} />
          </Box>
        </Stack>
      </Grid>
    </Grid>
  );
};
