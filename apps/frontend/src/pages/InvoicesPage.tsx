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
  Divider,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CreditCard, Eye, History, Mail, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { hasPermission, PERMISSIONS } from '@mobileshop/shared';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { useToast } from '../components/ToastProvider';
import { InvoicePreviewDialog } from '../components/InvoicePreviewDialog';
import { InvoiceEditDialog } from '../components/InvoiceEditDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { NumberField } from '../components/NumberField';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { RecordDrawer } from '../components/RecordDrawer';
import { useShortcutListener } from '../utils/shortcuts';

export const InvoicesPage: React.FC<{ mode?: 'sales' | 'invoices' }> = ({ mode = 'invoices' }) => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { user, settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [q, setQ] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [drawerInvoice, setDrawerInvoice] = useState<any | null>(null);
  const [editInvoiceObj, setEditInvoiceObj] = useState<any | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<any | null>(null);
  const [payDialogInvoice, setPayDialogInvoice] = useState<any | null>(null);
  const [payForm, setPayForm] = useState({ amount: 0, paymentMethod: 'CASH', referenceNo: '' });
  const [cancelInvoiceObj, setCancelInvoiceObj] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [returnInvoiceObj, setReturnInvoiceObj] = useState<any | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [emailInvoiceObj, setEmailInvoiceObj] = useState<any | null>(null);
  const [emailTo, setEmailTo] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteDialog, setDeleteDialog] = useState<{ mode: 'single' | 'selected' | 'all'; invoice?: any } | null>(null);

  const { data: invoices = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['invoices', branchId, q, paymentStatus, startDate, endDate, mode],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (paymentStatus) params.set('paymentStatus', paymentStatus);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const res = await apiClient.get(`/invoices?${params.toString()}`);
      return res.data.data;
    },
  });

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
      print: () => {
        if (!previewInvoice && invoices[0]) setPreviewInvoice(invoices[0]);
      },
      escape: () => {
        setDrawerInvoice(null);
        setEditInvoiceObj(null);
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

  const deleteInvoicesMutation = useMutation({
    mutationFn: async (target: { mode: 'single' | 'selected' | 'all'; invoice?: any }) => {
      if (target.mode === 'single' && target.invoice) {
        return (await apiClient.delete(`/invoices/${target.invoice.id}`)).data;
      }
      if (target.mode === 'all') {
        return (await apiClient.post('/invoices/bulk-delete', { deleteAll: true })).data;
      }
      return (await apiClient.post('/invoices/bulk-delete', { ids: selectedIds })).data;
    },
    onSuccess: (res) => {
      setDeleteDialog(null);
      setSelectedIds([]);
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['products-pos'] });
      qc.invalidateQueries({ queryKey: ['products-list'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      showToast(res.message || 'Invoice(s) deleted cleanly.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const canCancel = hasPermission(user?.permissions || [], PERMISSIONS.INVOICES_CANCEL);
  const canReturn = hasPermission(user?.permissions || [], PERMISSIONS.SALES_RETURN);
  const canEdit = canCancel || canReturn;

  const exportSalesUrl = (fmt: 'xlsx' | 'csv') =>
    `${getApiBaseUrl()}/invoices/export?format=${fmt}&token=${encodeURIComponent(token || '')}`;

  const columns: DataColumn<any>[] = [
    {
      id: 'invoiceNumber',
      label: 'Invoice #',
      sortable: true,
      sortValue: (inv) => inv.invoiceNumber,
      exportValue: (inv) => inv.invoiceNumber,
      render: (inv) => (
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Typography variant="body2" fontWeight={700}>{inv.invoiceNumber}</Typography>
          {(inv.revisions?.length || 0) > 0 && (
            <Tooltip title={`Last edit note: ${inv.revisions[0]?.editNotes || ''}`}>
              <Chip
                size="small"
                color="info"
                variant="outlined"
                icon={<History size={12} />}
                label={`Rev ${inv.revisions.length}`}
                sx={{ height: 20, fontSize: '0.68rem' }}
              />
            </Tooltip>
          )}
        </Stack>
      ),
    },
    {
      id: 'date',
      label: 'Date',
      sortable: true,
      sortValue: (inv) => new Date(inv.invoiceDate).getTime(),
      exportValue: (inv) => new Date(inv.invoiceDate).toLocaleString('en-IN'),
      render: (inv) => (
        <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
          {new Date(inv.invoiceDate).toLocaleDateString('en-IN')}
        </Typography>
      ),
    },
    {
      id: 'type',
      label: 'Type',
      sortable: true,
      sortValue: (inv) => inv.invoiceType,
      exportValue: (inv) => inv.invoiceType,
      render: (inv) => <Chip size="small" variant="outlined" label={inv.invoiceType} />,
    },
    {
      id: 'customer',
      label: 'Customer',
      sortable: true,
      sortValue: (inv) => inv.customer?.name || '',
      exportValue: (inv) => `${inv.customer?.name || ''} ${inv.customer?.mobile || ''}`.trim(),
      render: (inv) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{inv.customer?.name}</Typography>
          {inv.customer?.mobile && inv.customer.mobile !== '0000000000' && (
            <Typography variant="caption" color="text.secondary">{inv.customer.mobile}</Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'grandTotal',
      label: 'Grand Total',
      align: 'right',
      sortable: true,
      sortValue: (inv) => Number(inv.grandTotal),
      exportValue: (inv) => Number(inv.grandTotal),
      render: (inv) => <Typography variant="body2" className="tabular-nums" fontWeight={600}>{currency}{Number(inv.grandTotal).toFixed(2)}</Typography>,
    },
    {
      id: 'paidAmount',
      label: 'Paid',
      align: 'right',
      sortable: true,
      sortValue: (inv) => Number(inv.paidAmount),
      exportValue: (inv) => Number(inv.paidAmount),
      render: (inv) => <Typography variant="body2" className="tabular-nums">{currency}{Number(inv.paidAmount).toFixed(2)}</Typography>,
    },
    {
      id: 'balanceDue',
      label: 'Balance Due',
      align: 'right',
      sortable: true,
      sortValue: (inv) => Number(inv.balanceDue),
      exportValue: (inv) => Number(inv.balanceDue),
      render: (inv) => (
        <Typography variant="body2" className="tabular-nums" color={Number(inv.balanceDue) > 0 ? 'error.main' : 'text.primary'} fontWeight={600}>
          {currency}{Number(inv.balanceDue).toFixed(2)}
        </Typography>
      ),
    },
    {
      id: 'paymentStatus',
      label: 'Status',
      sortable: true,
      sortValue: (inv) => inv.paymentStatus,
      exportValue: (inv) => inv.paymentStatus,
      render: (inv) => (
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
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (inv) => (
        <Stack direction="row" spacing={0.25} justifyContent="flex-end" onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Preview & Print">
            <IconButton size="small" onClick={() => setPreviewInvoice(inv)}><Eye size={16} /></IconButton>
          </Tooltip>
          {canEdit && inv.status === 'FINALIZED' && inv.invoiceType !== 'CREDIT_NOTE' && inv.invoiceType !== 'RETURN' && (
            <Tooltip title="Edit Invoice">
              <IconButton size="small" color="info" onClick={() => setEditInvoiceObj(inv)}>
                <Pencil size={16} />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Email Invoice PDF">
            <IconButton size="small" color="primary" onClick={() => { setEmailInvoiceObj(inv); setEmailTo(inv.customer?.email || ''); }}>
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
          {canReturn && inv.status === 'FINALIZED' && inv.invoiceType === 'SALE' && (
            <Tooltip title="Sales Return">
              <IconButton size="small" color="warning" onClick={() => setReturnInvoiceObj(inv)}><RotateCcw size={16} /></IconButton>
            </Tooltip>
          )}
          {canCancel && inv.status === 'FINALIZED' && (
            <Tooltip title="Cancel Invoice">
              <IconButton size="small" color="warning" onClick={() => setCancelInvoiceObj(inv)}><Ban size={16} /></IconButton>
            </Tooltip>
          )}
          {canCancel && (
            <Tooltip title="Delete Invoice Permanently">
              <IconButton size="small" color="error" onClick={() => setDeleteDialog({ mode: 'single', invoice: inv })}><Trash2 size={16} /></IconButton>
            </Tooltip>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={mode === 'sales' ? 'Sales History' : 'Invoices & Billing'}
        subtitle="Inspect tax invoices, collect balance dues, process sales returns, email PDFs, and print bills"
        actions={
          canCancel && invoices.length > 0 ? (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<Trash2 size={15} />}
              onClick={() => setDeleteDialog({ mode: 'all' })}
            >
              Remove All ({invoices.length})
            </Button>
          ) : undefined
        }
      />

      <DataTable
        rows={invoices}
        columns={columns}
        getRowId={(inv) => inv.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        selectable={canCancel}
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        bulkActions={(ids) => (
          <Button
            size="small"
            variant="contained"
            color="error"
            startIcon={<Trash2 size={14} />}
            onClick={() => setDeleteDialog({ mode: 'selected' })}
          >
            Delete Selected ({ids.length})
          </Button>
        )}
        searchInputRef={searchRef}
        searchValue={q}
        onSearchChange={setQ}
        searchPlaceholder="Search invoice # or customer (Ctrl+F)..."
        hasActiveFilter={Boolean(paymentStatus || startDate || endDate)}
        onResetFilters={() => { setPaymentStatus(''); setStartDate(''); setEndDate(''); }}
        filters={
          <>
            <TextField
              select
              size="small"
              label="Status"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value)}
              sx={{ minWidth: 135 }}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="PAID">Paid</MenuItem>
              <MenuItem value="PARTIAL">Partial</MenuItem>
              <MenuItem value="DUE">Due</MenuItem>
              <MenuItem value="CANCELLED">Cancelled</MenuItem>
            </TextField>
            <TextField
              type="date"
              size="small"
              label="From"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              type="date"
              size="small"
              label="To"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
          </>
        }
        onExportExcel={() => window.open(exportSalesUrl('xlsx'), '_blank')}
        onExportCsv={() => window.open(exportSalesUrl('csv'), '_blank')}
        onRowClick={(inv) => setDrawerInvoice(inv)}
        emptyIllustration="invoice"
        emptyTitle="No invoices found."
        emptyDescription="Your completed sales and service invoices will appear here."
      />

      {/* Slide-over Invoice Detail Drawer */}
      <RecordDrawer
        open={Boolean(drawerInvoice)}
        onClose={() => setDrawerInvoice(null)}
        title={drawerInvoice ? `Invoice ${drawerInvoice.invoiceNumber}` : ''}
        subtitle={drawerInvoice ? `${drawerInvoice.customer?.name} • ${new Date(drawerInvoice.invoiceDate).toLocaleString('en-IN')}` : undefined}
        actions={
          drawerInvoice && (
            <>
              <Button size="small" variant="outlined" startIcon={<Eye size={15} />} onClick={() => { setPreviewInvoice(drawerInvoice); setDrawerInvoice(null); }}>
                Print / Preview PDF
              </Button>
              {canEdit && drawerInvoice.status === 'FINALIZED' && drawerInvoice.invoiceType !== 'CREDIT_NOTE' && drawerInvoice.invoiceType !== 'RETURN' && (
                <Button size="small" variant="outlined" color="info" startIcon={<Pencil size={15} />} onClick={() => { setEditInvoiceObj(drawerInvoice); setDrawerInvoice(null); }}>
                  Edit Invoice
                </Button>
              )}
              {Number(drawerInvoice.balanceDue) > 0 && drawerInvoice.status === 'FINALIZED' && (
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => {
                    setPayDialogInvoice(drawerInvoice);
                    setPayForm({ amount: Number(drawerInvoice.balanceDue), paymentMethod: 'CASH', referenceNo: '' });
                    setDrawerInvoice(null);
                  }}
                >
                  Collect {currency}{Number(drawerInvoice.balanceDue).toFixed(2)}
                </Button>
              )}
            </>
          )
        }
      >
        {drawerInvoice && (
          <Stack spacing={2}>
            <Stack direction="row" justifyContent="space-between">
              <Typography variant="body2">Grand Total</Typography>
              <Typography variant="subtitle1" fontWeight={700} className="tabular-nums">{currency}{Number(drawerInvoice.grandTotal).toFixed(2)}</Typography>
            </Stack>
            <Stack direction="row" justifyContent="space-between">
              <Typography variant="body2">Paid Amount</Typography>
              <Typography variant="body2" color="success.main" className="tabular-nums">{currency}{Number(drawerInvoice.paidAmount).toFixed(2)}</Typography>
            </Stack>
            <Stack direction="row" justifyContent="space-between">
              <Typography variant="body2">Balance Due</Typography>
              <Typography variant="body2" color="error.main" fontWeight={700} className="tabular-nums">{currency}{Number(drawerInvoice.balanceDue).toFixed(2)}</Typography>
            </Stack>
            <Divider />
            <Typography variant="subtitle2">Billed Items</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Item</TableCell>
                  <TableCell align="right">Qty</TableCell>
                  <TableCell align="right">Total</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(drawerInvoice.items || []).map((item: any) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.itemName}</TableCell>
                    <TableCell align="right">{item.quantity}</TableCell>
                    <TableCell align="right" className="tabular-nums">{currency}{Number(item.lineTotal).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {drawerInvoice.notes && (
              <>
                <Divider />
                <Box>
                  <Typography variant="subtitle2" gutterBottom>Invoice Notes</Typography>
                  <Typography variant="body2" color="text.secondary">{drawerInvoice.notes}</Typography>
                </Box>
              </>
            )}
            <Divider />
            <Box>
              <Stack direction="row" spacing={1} alignItems="center" mb={1}>
                <History size={16} />
                <Typography variant="subtitle2">
                  Edit History &amp; Notes ({drawerInvoice.revisions?.length || 0})
                </Typography>
              </Stack>
              {(drawerInvoice.revisions || []).length === 0 ? (
                <Typography variant="caption" color="text.secondary">
                  No edits recorded since initial billing.
                </Typography>
              ) : (
                <Stack spacing={1}>
                  {drawerInvoice.revisions.map((rev: any) => (
                    <Box
                      key={rev.id}
                      sx={{
                        p: 1.25,
                        borderRadius: 2,
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'action.hover',
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={0.5}>
                        <Typography variant="caption" fontWeight={700}>
                          Revision #{rev.revisionNumber} • {rev.editedBy?.fullName || rev.editedBy?.username || 'Staff'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(rev.createdAt).toLocaleString('en-IN')}
                        </Typography>
                      </Stack>
                      <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 500 }}>
                        {rev.editNotes}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                        Total: {currency}{Number(rev.previousTotal).toFixed(2)} → {currency}{Number(rev.newTotal).toFixed(2)}
                        {rev.previousSnapshot?.customerName && rev.newSnapshot?.customerName && rev.previousSnapshot.customerName !== rev.newSnapshot.customerName
                          ? ` • Customer: ${rev.previousSnapshot.customerName} → ${rev.newSnapshot.customerName}`
                          : ''}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              )}
            </Box>
          </Stack>
        )}
      </RecordDrawer>

      {/* Collect Payment Dialog */}
      <Dialog open={Boolean(payDialogInvoice)} onClose={() => setPayDialogInvoice(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Collect Payment — {payDialogInvoice?.invoiceNumber}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <Typography variant="body2">
              Remaining Balance: <strong>{currency}{Number(payDialogInvoice?.balanceDue || 0).toFixed(2)}</strong>
            </Typography>
            <NumberField label="Amount" value={payForm.amount} onValueChange={(v) => setPayForm({ ...payForm, amount: v })} fullWidth />
            <TextField select label="Payment Method" value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })} fullWidth>
              <MenuItem value="CASH">Cash</MenuItem>
              <MenuItem value="UPI">UPI</MenuItem>
              <MenuItem value="CARD">Card</MenuItem>
              <MenuItem value="BANK_TRANSFER">Bank Transfer</MenuItem>
            </TextField>
            <TextField label="Reference No" value={payForm.referenceNo} onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })} fullWidth />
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
            Confirm Cancel &amp; Restore Stock
          </Button>
        </DialogActions>
      </Dialog>

      {/* Return Dialog */}
      <Dialog open={Boolean(returnInvoiceObj)} onClose={() => setReturnInvoiceObj(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Sales Return — {returnInvoiceObj?.invoiceNumber}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" mb={1.5}>
            Issues a credit note and returns all billed items &amp; IMEIs back to stock.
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

      <InvoiceEditDialog
        open={Boolean(editInvoiceObj)}
        invoice={editInvoiceObj}
        onClose={() => setEditInvoiceObj(null)}
        onSaved={(updated) => {
          qc.invalidateQueries({ queryKey: ['invoices'] });
          qc.invalidateQueries({ queryKey: ['dashboard'] });
          qc.invalidateQueries({ queryKey: ['products-list'] });
          qc.invalidateQueries({ queryKey: ['products-pos'] });
          setDrawerInvoice(updated);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteDialog)}
        title={
          deleteDialog?.mode === 'all'
            ? `Remove All ${invoices.length} Invoices?`
            : deleteDialog?.mode === 'selected'
              ? `Delete ${selectedIds.length} Selected Invoice(s)?`
              : `Delete Invoice ${deleteDialog?.invoice?.invoiceNumber || ''}?`
        }
        message="This removes the selected invoice(s) and automatically restores stock & IMEI availability for any finalized sales bills."
        confirmLabel="Delete Permanently"
        confirmColor="error"
        loading={deleteInvoicesMutation.isPending}
        onConfirm={() => deleteDialog && deleteInvoicesMutation.mutate(deleteDialog)}
        onClose={() => setDeleteDialog(null)}
      />
    </Stack>
  );
};
