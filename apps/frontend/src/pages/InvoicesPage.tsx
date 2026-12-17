import React, { useRef, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CreditCard, Download, Eye, FileSpreadsheet, Mail, RotateCcw } from 'lucide-react';
import { hasPermission, PERMISSIONS } from '@mobileshop/shared';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { InvoicePreviewDialog } from '../components/InvoicePreviewDialog';
import { NumberField } from '../components/NumberField';
import { TableSkeleton } from '../components/LoadingState';
import { usePagination } from '../hooks/usePagination';
import { useShortcutListener } from '../utils/shortcuts';

export const InvoicesPage: React.FC<{ mode?: 'sales' | 'invoices' }> = ({ mode = 'invoices' }) => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { user, settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState<any | null>(null);

  const [payDialogInvoice, setPayDialogInvoice] = useState<any | null>(null);
  const [payForm, setPayForm] = useState({ amount: 0, paymentMethod: 'CASH', referenceNo: '' });

  const [cancelInvoiceObj, setCancelInvoiceObj] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [returnInvoiceObj, setReturnInvoiceObj] = useState<any | null>(null);
  const [returnReason, setReturnReason] = useState('');

  const [emailInvoiceObj, setEmailInvoiceObj] = useState<any | null>(null);
  const [emailTo, setEmailTo] = useState('');

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['invoices', branchId, q, paymentStatus, mode],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (paymentStatus) params.set('paymentStatus', paymentStatus);
      const res = await apiClient.get(`/invoices?${params.toString()}`);
      return res.data.data;
    },
  });

  const pag = usePagination<any>(invoices);

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
      print: () => {
        if (!previewInvoice && invoices[0]) setPreviewInvoice(invoices[0]);
      },
      escape: () => {
        setPreviewInvoice(null);
        setPayDialogInvoice(null);
        setCancelInvoiceObj(null);
        setReturnInvoiceObj(null);
        setEmailInvoiceObj(null);
      },
    },
    [previewInvoice, invoices]
  );

  const payMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post(`/invoices/${payDialogInvoice.id}/payments`, payForm)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setPayDialogInvoice(null);
      showToast('Payment recorded successfully.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.post(`/invoices/${cancelInvoiceObj.id}/cancel`, { reason: cancelReason })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['products-pos'] });
      setCancelInvoiceObj(null);
      setCancelReason('');
      showToast('Invoice cancelled and stock restored.', 'info');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const returnMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/invoices/${returnInvoiceObj.id}/return`, {
          reason: returnReason,
          refundMethod: 'CASH',
          items: returnInvoiceObj.items.map((i: any) => ({ invoiceItemId: i.id, quantity: i.quantity })),
        })
      ).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['products-pos'] });
      setReturnInvoiceObj(null);
      setReturnReason('');
      showToast('Sales return & credit note processed.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const emailMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post(`/invoices/${emailInvoiceObj.id}/email`, {
          toEmail: emailTo.trim(),
          paperSize: settings?.defaultPaperSize || 'A4',
        })
      ).data.data,
    onSuccess: () => {
      setEmailInvoiceObj(null);
      showToast(`Invoice emailed to ${emailTo}!`, 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const canCancel = hasPermission(user?.permissions || [], PERMISSIONS.INVOICES_CANCEL);
  const canReturn = hasPermission(user?.permissions || [], PERMISSIONS.SALES_RETURN);

  const exportSalesUrl = (fmt: 'xlsx' | 'csv') =>
    `${getApiBaseUrl()}/invoices/export?format=${fmt}&token=${encodeURIComponent(token || '')}`;

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" alignItems={{ md: 'center' }} gap={2}>
        <Box>
          <Typography variant="h4">{mode === 'sales' ? 'Sales History' : 'Invoices & Billing'}</Typography>
          <Typography variant="body2" color="text.secondary">
            View & reprint bills, email PDF invoices, collect dues, and download sales spreadsheets
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} flexWrap="wrap">
          <TextField
            size="small"
            placeholder="Search invoice #, name, mobile..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <TextField
            select
            size="small"
            label="Payment Status"
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            sx={{ minWidth: 145 }}
          >
            <MenuItem value="">All</MenuItem>
            <MenuItem value="PAID">Paid</MenuItem>
            <MenuItem value="PARTIAL">Partial</MenuItem>
            <MenuItem value="DUE">Due</MenuItem>
            <MenuItem value="CANCELLED">Cancelled</MenuItem>
          </TextField>
          <Button variant="outlined" startIcon={<FileSpreadsheet size={16} />} href={exportSalesUrl('xlsx')} target="_blank">
            Excel Sales
          </Button>
          <Button variant="outlined" startIcon={<Download size={16} />} href={exportSalesUrl('csv')} target="_blank">
            CSV Sales
          </Button>
        </Stack>
      </Stack>

      <GlassCard sx={{ overflowX: 'auto' }}>
        {isLoading ? (
          <TableSkeleton rows={6} />
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Invoice #</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Customer</TableCell>
                <TableCell align="right">Grand Total</TableCell>
                <TableCell align="right">Paid</TableCell>
                <TableCell align="right">Balance Due</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {pag.pagedRows.map((inv: any) => (
                <TableRow key={inv.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{inv.invoiceNumber}</TableCell>
                  <TableCell>{new Date(inv.invoiceDate).toLocaleString()}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={inv.invoiceType} /></TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={600}>{inv.customer?.name}</Typography>
                    {inv.customer?.mobile && inv.customer.mobile !== '0000000000' && (
                      <Typography variant="caption" color="text.secondary">{inv.customer.mobile}</Typography>
                    )}
                  </TableCell>
                  <TableCell align="right" className="tabular-nums">{currency}{Number(inv.grandTotal).toFixed(2)}</TableCell>
                  <TableCell align="right" className="tabular-nums">{currency}{Number(inv.paidAmount).toFixed(2)}</TableCell>
                  <TableCell align="right" className="tabular-nums">{currency}{Number(inv.balanceDue).toFixed(2)}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={inv.paymentStatus}
                      color={
                        inv.paymentStatus === 'PAID'
                          ? 'success'
                          : inv.paymentStatus === 'PARTIAL'
                            ? 'warning'
                            : inv.paymentStatus === 'CANCELLED'
                              ? 'default'
                              : 'error'
                      }
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                      <Tooltip title="Preview & Print">
                        <IconButton size="small" onClick={() => setPreviewInvoice(inv)}>
                          <Eye size={16} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Email Invoice PDF">
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => {
                            setEmailInvoiceObj(inv);
                            setEmailTo(inv.customer?.email || '');
                          }}
                        >
                          <Mail size={16} />
                        </IconButton>
                      </Tooltip>
                      {Number(inv.balanceDue) > 0 && inv.status === 'FINALIZED' && (
                        <Tooltip title="Collect Payment">
                          <IconButton
                            size="small"
                            color="success"
                            onClick={() => {
                              setPayDialogInvoice(inv);
                              setPayForm({ amount: Number(inv.balanceDue), paymentMethod: 'CASH', referenceNo: '' });
                            }}
                          >
                            <CreditCard size={16} />
                          </IconButton>
                        </Tooltip>
                      )}
                      {canReturn && inv.status === 'FINALIZED' && inv.invoiceType !== 'RETURN' && (
                        <Tooltip title="Process Return">
                          <IconButton size="small" color="warning" onClick={() => setReturnInvoiceObj(inv)}>
                            <RotateCcw size={16} />
                          </IconButton>
                        </Tooltip>
                      )}
                      {canCancel && inv.status === 'FINALIZED' && (
                        <Tooltip title="Cancel Invoice">
                          <IconButton size="small" color="error" onClick={() => setCancelInvoiceObj(inv)}>
                            <Ban size={16} />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {!isLoading && (
          <TablePagination
            component="div"
            count={pag.totalCount}
            page={pag.page}
            rowsPerPage={pag.rowsPerPage}
            onPageChange={pag.onPageChange}
            onRowsPerPageChange={pag.onRowsPerPageChange}
          />
        )}
      </GlassCard>

      {/* Collect Payment Dialog */}
      <Dialog open={Boolean(payDialogInvoice)} onClose={() => setPayDialogInvoice(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Collect Payment — {payDialogInvoice?.invoiceNumber}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <Typography variant="body2">
              Remaining Balance: <strong>{currency}{Number(payDialogInvoice?.balanceDue || 0).toFixed(2)}</strong>
            </Typography>
            <NumberField
              label="Amount"
              value={payForm.amount}
              onValueChange={(v) => setPayForm({ ...payForm, amount: v })}
              fullWidth
            />
            <TextField
              select
              label="Payment Method"
              value={payForm.paymentMethod}
              onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
              fullWidth
            >
              <MenuItem value="CASH">Cash</MenuItem>
              <MenuItem value="UPI">UPI</MenuItem>
              <MenuItem value="CARD">Card</MenuItem>
              <MenuItem value="BANK_TRANSFER">Bank Transfer</MenuItem>
            </TextField>
            <TextField
              label="Reference No"
              value={payForm.referenceNo}
              onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPayDialogInvoice(null)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={payMutation.isPending ? <CircularProgress size={14} color="inherit" /> : undefined}
            onClick={() => payMutation.mutate()}
            disabled={payMutation.isPending}
          >
            Record Payment
          </Button>
        </DialogActions>
      </Dialog>

      {/* Email Invoice Dialog */}
      <Dialog open={Boolean(emailInvoiceObj)} onClose={() => setEmailInvoiceObj(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Email Invoice — {emailInvoiceObj?.invoiceNumber}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField
              label="Customer Email"
              type="email"
              placeholder="customer@example.com"
              value={emailTo}
              onChange={(e) => setEmailTo(e.target.value)}
              fullWidth
              autoFocus
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEmailInvoiceObj(null)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={emailMutation.isPending ? <CircularProgress size={14} color="inherit" /> : <Mail size={15} />}
            disabled={!emailTo.trim() || emailMutation.isPending}
            onClick={() => emailMutation.mutate()}
          >
            {emailMutation.isPending ? 'Sending...' : 'Send Email'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Cancel Invoice Dialog */}
      <Dialog open={Boolean(cancelInvoiceObj)} onClose={() => setCancelInvoiceObj(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Cancel Invoice {cancelInvoiceObj?.invoiceNumber}</DialogTitle>
        <DialogContent>
          <TextField
            label="Cancellation Reason"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            fullWidth
            multiline
            rows={2}
            sx={{ mt: 1 }}
            required
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelInvoiceObj(null)}>Close</Button>
          <Button
            variant="contained"
            color="error"
            disabled={cancelReason.trim().length < 3 || cancelMutation.isPending}
            onClick={() => cancelMutation.mutate()}
          >
            Confirm Cancel & Restore Stock
          </Button>
        </DialogActions>
      </Dialog>

      {/* Return Dialog */}
      <Dialog open={Boolean(returnInvoiceObj)} onClose={() => setReturnInvoiceObj(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Sales Return — {returnInvoiceObj?.invoiceNumber}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={1.5}>
            Issues a full credit note and returns all billed items & IMEIs back to stock.
          </Typography>
          <TextField
            label="Return Reason"
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            fullWidth
            multiline
            rows={2}
            required
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReturnInvoiceObj(null)}>Close</Button>
          <Button
            variant="contained"
            color="warning"
            disabled={returnReason.trim().length < 2 || returnMutation.isPending}
            onClick={() => returnMutation.mutate()}
          >
            Process Return
          </Button>
        </DialogActions>
      </Dialog>

      <InvoicePreviewDialog
        open={Boolean(previewInvoice)}
        invoice={previewInvoice}
        onClose={() => setPreviewInvoice(null)}
      />
    </Stack>
  );
};
