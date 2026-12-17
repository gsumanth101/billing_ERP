import React, { useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { Download, Mail, Printer } from 'lucide-react';
import { DEFAULT_INVOICE_TEMPLATE_CONFIG, InvoiceTemplateConfig } from '@mobileshop/shared';
import { apiClient, getApiBaseUrl, resolveAssetUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from './ToastProvider';
import { useShortcutListener } from '../utils/shortcuts';

interface InvoicePreviewDialogProps {
  open: boolean;
  invoice: any | null;
  onClose: () => void;
  templateOverride?: InvoiceTemplateConfig;
}

export const InvoiceSheet: React.FC<{
  invoice: any;
  paperSize: '58mm' | '80mm' | 'A4';
  templateOverride?: InvoiceTemplateConfig;
}> = ({ invoice, paperSize, templateOverride }) => {
  const settings = useAppStore((s) => s.settings);
  const tpl: InvoiceTemplateConfig = {
    ...DEFAULT_INVOICE_TEMPLATE_CONFIG,
    ...(settings?.invoiceTemplateConfig || {}),
    ...(templateOverride || {}),
  };

  const currency = settings?.currencySymbol || '₹';
  const accent = tpl.accentColor || '#0F172A';
  const maxPreviewWidth = paperSize === '58mm' ? 270 : paperSize === '80mm' ? 355 : 740;
  const fontScale = tpl.fontScale === 'compact' ? 0.9 : tpl.fontScale === 'large' ? 1.08 : 1;

  return (
    <Box
      sx={{
        mx: 'auto',
        width: '100%',
        maxWidth: maxPreviewWidth,
        bgcolor: '#FFFFFF',
        color: '#0F172A',
        p: paperSize === 'A4' ? 3.5 : 2,
        borderRadius: 2,
        border: '1px solid #CBD5E1',
        boxShadow: '0 6px 24px rgba(0,0,0,0.08)',
        fontSize: `${fontScale}rem`,
      }}
    >
      {paperSize === 'A4' && tpl.headerStyle === 'modern' && (
        <Box sx={{ height: 5, borderRadius: 1, bgcolor: accent, mb: 2 }} />
      )}

      <Stack
        direction={paperSize === 'A4' ? 'row' : 'column'}
        justifyContent="space-between"
        alignItems={paperSize === 'A4' ? 'flex-start' : 'center'}
        spacing={1.5}
        mb={1.5}
      >
        <Stack direction={paperSize === 'A4' ? 'row' : 'column'} spacing={1.5} alignItems={paperSize === 'A4' ? 'flex-start' : 'center'}>
          {tpl.showLogo && settings?.logoUrl && (
            <Box
              component="img"
              src={resolveAssetUrl(settings.logoUrl)}
              alt="Shop Logo"
              sx={{
                width: paperSize === 'A4' ? 56 : 44,
                height: paperSize === 'A4' ? 56 : 44,
                borderRadius: 1.5,
                objectFit: 'contain',
                border: '1px solid #E2E8F0',
              }}
            />
          )}
          <Box textAlign={paperSize === 'A4' ? 'left' : 'center'}>
            <Typography variant={paperSize === 'A4' ? 'h5' : 'subtitle1'} fontWeight={700} color={accent}>
              {settings?.shopName || 'MobileShop ERP'}
            </Typography>
            {settings?.address && (
              <Typography variant="caption" display="block" color="#475569">
                {settings.address}
              </Typography>
            )}
            <Typography variant="caption" display="block" color="#475569">
              {settings?.phone ? `Ph: ${settings.phone}` : ''}
              {tpl.showGstin && settings?.gstin && invoice.isGst ? ` | GSTIN: ${settings.gstin}` : ''}
            </Typography>
            {tpl.headerNote && (
              <Typography variant="caption" display="block" color={accent} fontWeight={600}>
                {tpl.headerNote}
              </Typography>
            )}
          </Box>
        </Stack>

        {paperSize === 'A4' && (
          <Box textAlign="right">
            <Typography variant="h6" fontWeight={700} color={accent}>
              {invoice.isGst ? 'TAX INVOICE' : 'INVOICE'}
            </Typography>
            <Typography variant="caption" color="#334155" display="block">
              No: <strong>{invoice.invoiceNumber}</strong>
            </Typography>
            <Typography variant="caption" color="#334155" display="block">
              Date: {new Date(invoice.invoiceDate).toLocaleString()}
            </Typography>
            <Typography variant="caption" color="#334155" display="block">
              Status: <strong>{invoice.paymentStatus}</strong>
            </Typography>
          </Box>
        )}
      </Stack>

      <Divider sx={{ my: 1, borderColor: '#CBD5E1' }} />

      <Stack direction={paperSize === 'A4' ? 'row' : 'column'} justifyContent="space-between" spacing={1} mb={1.5}>
        {paperSize !== 'A4' && (
          <Box>
            <Typography variant="caption" fontWeight={700} color={accent} display="block">
              {invoice.isGst ? 'TAX INVOICE' : 'RETAIL RECEIPT'}
            </Typography>
            <Typography variant="caption" color="#334155" display="block">
              No: <strong>{invoice.invoiceNumber}</strong> | {new Date(invoice.invoiceDate).toLocaleString()}
            </Typography>
          </Box>
        )}
        <Box>
          <Typography variant="caption" color="#334155" display="block">
            Customer: <strong>{invoice.customer?.name}</strong>
          </Typography>
          {invoice.customer?.mobile && invoice.customer.mobile !== '0000000000' && (
            <Typography variant="caption" color="#334155" display="block">
              Mobile: {invoice.customer.mobile}
            </Typography>
          )}
          {tpl.showGstin && invoice.customer?.gstin && (
            <Typography variant="caption" color="#334155" display="block">
              GSTIN: {invoice.customer.gstin}
            </Typography>
          )}
          {tpl.showCustomerAddress && invoice.customer?.address && (
            <Typography variant="caption" color="#475569" display="block">
              {invoice.customer.address}
            </Typography>
          )}
        </Box>
      </Stack>

      <Table
        size="small"
        sx={{
          '& td, & th': {
            color: '#0F172A',
            borderColor: '#E2E8F0',
            px: 0.8,
            py: 0.6,
            fontSize: paperSize === '58mm' ? '0.68rem' : '0.78rem',
          },
        }}
      >
        <TableHead>
          <TableRow sx={{ bgcolor: paperSize === 'A4' ? accent : '#F8FAFC' }}>
            <TableCell sx={{ color: paperSize === 'A4' ? '#FFFFFF !important' : '#0F172A' }}>Item</TableCell>
            {paperSize === 'A4' && tpl.showHsn && (
              <TableCell sx={{ color: '#FFFFFF !important' }}>HSN</TableCell>
            )}
            <TableCell align="right" sx={{ color: paperSize === 'A4' ? '#FFFFFF !important' : '#0F172A' }}>Qty</TableCell>
            <TableCell align="right" sx={{ color: paperSize === 'A4' ? '#FFFFFF !important' : '#0F172A' }}>Rate</TableCell>
            <TableCell align="right" sx={{ color: paperSize === 'A4' ? '#FFFFFF !important' : '#0F172A' }}>Total</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {(invoice.items || []).map((item: any, idx: number) => (
            <TableRow key={item.id || idx}>
              <TableCell>
                <Typography variant="caption" fontWeight={600} display="block" color="#0F172A">
                  {item.itemName}
                </Typography>
                {tpl.showImei && item.imeiSnapshot && (
                  <Typography variant="caption" color="#64748B" display="block" sx={{ fontSize: '0.68rem' }}>
                    IMEI/SN: {item.imeiSnapshot}
                  </Typography>
                )}
              </TableCell>
              {paperSize === 'A4' && tpl.showHsn && <TableCell>{item.hsnSacCode || '-'}</TableCell>}
              <TableCell align="right" className="tabular-nums">{item.quantity}</TableCell>
              <TableCell align="right" className="tabular-nums">{Number(item.unitPrice).toFixed(2)}</TableCell>
              <TableCell align="right" className="tabular-nums">{Number(item.lineTotal).toFixed(2)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Stack spacing={0.4} mt={1.5} alignItems="flex-end">
        <Typography variant="caption" color="#334155" className="tabular-nums">
          Subtotal: {currency}{Number(invoice.subtotal).toFixed(2)}
        </Typography>
        {tpl.showDiscount && Number(invoice.totalDiscount) > 0 && (
          <Typography variant="caption" color="#059669" className="tabular-nums">
            Discount: -{currency}{Number(invoice.totalDiscount).toFixed(2)}
          </Typography>
        )}
        {invoice.isGst && (
          <>
            {Number(invoice.cgstTotal) > 0 && (
              <Typography variant="caption" color="#334155" className="tabular-nums">
                CGST: {currency}{Number(invoice.cgstTotal).toFixed(2)} | SGST: {currency}{Number(invoice.sgstTotal).toFixed(2)}
              </Typography>
            )}
            {Number(invoice.igstTotal) > 0 && (
              <Typography variant="caption" color="#334155" className="tabular-nums">
                IGST: {currency}{Number(invoice.igstTotal).toFixed(2)}
              </Typography>
            )}
          </>
        )}
        <Typography variant="subtitle1" fontWeight={700} color={accent} className="tabular-nums">
          Grand Total: {currency}{Number(invoice.grandTotal).toFixed(2)}
        </Typography>
        <Typography variant="caption" color="#334155" className="tabular-nums">
          Paid: {currency}{Number(invoice.paidAmount).toFixed(2)} | Balance Due: {currency}{Number(invoice.balanceDue).toFixed(2)}
        </Typography>
      </Stack>

      {(tpl.showTerms && (invoice.terms || settings?.invoiceTerms)) || (paperSize === 'A4' && tpl.showSignature) ? (
        <Stack direction="row" justifyContent="space-between" alignItems="flex-end" mt={2} spacing={2}>
          {tpl.showTerms && (
            <Box flex={1}>
              <Typography variant="caption" fontWeight={700} color="#334155" display="block">
                Terms & Conditions
              </Typography>
              <Typography variant="caption" color="#64748B" sx={{ fontSize: '0.68rem' }}>
                {invoice.terms || settings?.invoiceTerms}
              </Typography>
            </Box>
          )}
          {paperSize === 'A4' && tpl.showSignature && (
            <Box textAlign="center" minWidth={120}>
              <Box sx={{ borderBottom: '1px solid #94A3B8', height: 24, mb: 0.5 }} />
              <Typography variant="caption" color="#475569">
                Authorised Signatory
              </Typography>
            </Box>
          )}
        </Stack>
      ) : null}

      <Divider sx={{ my: 1.5, borderColor: '#CBD5E1' }} />
      <Typography variant="caption" display="block" textAlign="center" color="#475569">
        {tpl.footerNote || settings?.invoiceFooter}
      </Typography>
      {invoice.isGst && (
        <Typography variant="caption" display="block" textAlign="center" color="#64748B" sx={{ fontSize: '0.65rem', mt: 0.5 }}>
          {settings?.gstDisclaimer}
        </Typography>
      )}
    </Box>
  );
};

export const InvoicePreviewDialog: React.FC<InvoicePreviewDialogProps> = ({ open, invoice, onClose, templateOverride }) => {
  const settings = useAppStore((s) => s.settings);
  const token = useAppStore((s) => s.token);
  const { showToast } = useToast();
  const [paperSize, setPaperSize] = useState<'58mm' | '80mm' | 'A4'>(settings?.defaultPaperSize || '80mm');
  const [printing, setPrinting] = useState(false);

  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [toEmail, setToEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const handlePrint = async () => {
    if (!invoice) return;
    setPrinting(true);
    try {
      const pdfUrlLocal = `${getApiBaseUrl()}/invoices/${invoice.id}/pdf?paper=${paperSize}&token=${encodeURIComponent(token || '')}`;
      if (window.electronAPI?.printPdfUrl) {
        await window.electronAPI.printPdfUrl(pdfUrlLocal, {
          printerName: settings?.defaultPrinterName || undefined,
          paperSize,
          silent: false,
        });
        showToast('Sent invoice to printer.', 'success');
      } else {
        window.open(pdfUrlLocal, '_blank');
      }
    } catch (err: any) {
      showToast(err.message || 'Print failed', 'error');
    } finally {
      setPrinting(false);
    }
  };

  useShortcutListener(
    {
      print: () => {
        if (open && invoice && !printing) void handlePrint();
      },
      escape: () => {
        if (emailDialogOpen) setEmailDialogOpen(false);
        else if (open) onClose();
      },
    },
    [open, invoice?.id, printing, emailDialogOpen, paperSize]
  );

  if (!invoice) return null;

  const pdfUrl = `${getApiBaseUrl()}/invoices/${invoice.id}/pdf?paper=${paperSize}&token=${encodeURIComponent(token || '')}`;

  const handleDownloadPdf = () => {
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = `${invoice.invoiceNumber}-${paperSize}.pdf`;
    a.target = '_blank';
    a.click();
  };

  const handleSendEmail = async () => {
    setSendingEmail(true);
    try {
      await apiClient.post(`/invoices/${invoice.id}/email`, {
        toEmail: toEmail.trim(),
        paperSize,
      });
      showToast(`Invoice emailed to ${toEmail}`, 'success');
      setEmailDialogOpen(false);
    } catch (err: any) {
      showToast(err.message || 'Failed to send email', 'error');
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="h6">Invoice Preview — {invoice.invoiceNumber}</Typography>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={paperSize}
            onChange={(_, val) => val && setPaperSize(val)}
          >
            <ToggleButton value="58mm">58mm Thermal</ToggleButton>
            <ToggleButton value="80mm">80mm Thermal</ToggleButton>
            <ToggleButton value="A4">A4 Tax Invoice</ToggleButton>
          </ToggleButtonGroup>
        </DialogTitle>
        <DialogContent dividers>
          <InvoiceSheet invoice={invoice} paperSize={paperSize} templateOverride={templateOverride} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, gap: 1, flexWrap: 'wrap' }}>
          <Button onClick={onClose}>Close</Button>
          <Button
            startIcon={<Mail size={16} />}
            variant="outlined"
            onClick={() => {
              setToEmail(invoice.customer?.email || '');
              setEmailDialogOpen(true);
            }}
          >
            Email Invoice
          </Button>
          <Button startIcon={<Download size={16} />} variant="outlined" onClick={handleDownloadPdf}>
            Export PDF
          </Button>
          <Button
            startIcon={printing ? <CircularProgress size={16} color="inherit" /> : <Printer size={16} />}
            variant="contained"
            onClick={handlePrint}
            disabled={printing}
          >
            {printing ? 'Printing...' : 'Print Bill'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={emailDialogOpen} onClose={() => setEmailDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Email Invoice {invoice.invoiceNumber}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <Typography variant="body2" color="text.secondary">
              Sends the formatted {paperSize} PDF invoice using your configured SMTP template in Settings.
            </Typography>
            <TextField
              label="Recipient Email Address"
              type="email"
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="customer@example.com"
              fullWidth
              autoFocus
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEmailDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={sendingEmail ? <CircularProgress size={15} color="inherit" /> : <Mail size={15} />}
            disabled={!toEmail.trim() || sendingEmail}
            onClick={handleSendEmail}
          >
            {sendingEmail ? 'Sending...' : 'Send Email'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
