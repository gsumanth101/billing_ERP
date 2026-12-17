import React, { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid2 as Grid,
  MenuItem,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Printer, Receipt, Wrench } from 'lucide-react';
import { REPAIR_STATUS_LABELS, REPAIR_STATUSES, RepairStatus } from '@mobileshop/shared';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { InvoicePreviewDialog } from '../components/InvoicePreviewDialog';
import { NumberField } from '../components/NumberField';
import { usePagination } from '../hooks/usePagination';
import { useShortcutListener } from '../utils/shortcuts';

export const RepairsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';

  const [statusFilter, setStatusFilter] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [newJob, setNewJob] = useState({
    customerId: '',
    deviceBrand: '',
    deviceModel: '',
    imei: '',
    serialNumber: '',
    reportedProblem: '',
    physicalCondition: '',
    accessoriesReceived: '',
    technicianId: '',
    estimatedCost: 0,
    advancePaid: 0,
    expectedDeliveryDate: '',
  });

  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState<RepairStatus>('INITIAL_INSPECTION');
  const [statusNote, setStatusNote] = useState('');

  const [partForm, setPartForm] = useState({ productId: '', quantity: 1 });
  const [billForm, setBillForm] = useState({
    labourCharge: 500,
    serviceCharge: 0,
    discountAmount: 0,
    amountPaidNow: 0,
    paymentMethod: 'CASH' as 'CASH' | 'UPI' | 'CARD',
    markDelivered: true,
  });
  const [generatedInvoice, setGeneratedInvoice] = useState<any | null>(null);

  const { data: jobs = [] } = useQuery({
    queryKey: ['repairs', branchId, statusFilter],
    queryFn: async () => {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      return (await apiClient.get(`/repairs${qs}`)).data.data;
    },
  });

  const pag = usePagination<any>(jobs);

  useShortcutListener(
    {
      'new-record': () => setNewOpen(true),
      escape: () => {
        setNewOpen(false);
        setSelectedJobId(null);
        setGeneratedInvoice(null);
      },
    },
    []
  );

  const { data: jobDetail } = useQuery({
    queryKey: ['repair-detail', selectedJobId],
    queryFn: async () => (await apiClient.get(`/repairs/${selectedJobId}`)).data.data,
    enabled: Boolean(selectedJobId),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-pos', branchId],
    queryFn: async () => (await apiClient.get('/customers')).data.data,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users-list'],
    queryFn: async () => (await apiClient.get('/users')).data.data,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['products-list', branchId],
    queryFn: async () => (await apiClient.get('/products')).data.data,
  });

  const createJobMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/repairs', newJob)).data.data,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['repairs'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setNewOpen(false);
      setSelectedJobId(created.id);
      showToast(`Repair Job ${created.jobNumber} registered!`, 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: async () =>
      (await apiClient.patch(`/repairs/${selectedJobId}/status`, { status: nextStatus, notes: statusNote })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['repairs'] });
      qc.invalidateQueries({ queryKey: ['repair-detail', selectedJobId] });
      setStatusNote('');
      showToast('Repair status updated.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const addPartMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/repairs/${selectedJobId}/parts`, partForm)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['repair-detail', selectedJobId] });
      qc.invalidateQueries({ queryKey: ['products-list'] });
      setPartForm({ productId: '', quantity: 1 });
      showToast('Spare part added & deducted from stock.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const billMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/repairs/${selectedJobId}/invoice`, billForm)).data.data,
    onSuccess: (invoice) => {
      qc.invalidateQueries({ queryKey: ['repairs'] });
      qc.invalidateQueries({ queryKey: ['repair-detail', selectedJobId] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
      setGeneratedInvoice(invoice);
      showToast(`Service Invoice ${invoice.invoiceNumber} generated!`, 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const printIntakeReceipt = (jobId: string) => {
    const url = `${getApiBaseUrl()}/repairs/${jobId}/receipt-pdf?token=${encodeURIComponent(token || '')}`;
    if (window.electronAPI?.printPdfUrl) {
      window.electronAPI.printPdfUrl(url, { paperSize: 'A4', silent: false });
    } else {
      window.open(url, '_blank');
    }
  };

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h4">Mobile Repair & Servicing</Typography>
          <Typography variant="body2" color="text.secondary">
            Track device intake, 10-stage repair workflow, spare parts consumption, and GST service billing
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5}>
          <TextField
            select
            size="small"
            label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 200 }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            {REPAIR_STATUSES.map((st) => (
              <MenuItem key={st} value={st}>{REPAIR_STATUS_LABELS[st]}</MenuItem>
            ))}
          </TextField>
          <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => setNewOpen(true)}>
            Register Repair Job (Ctrl+N)
          </Button>
        </Stack>
      </Stack>

      <GlassCard sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Job ID</TableCell>
              <TableCell>Customer</TableCell>
              <TableCell>Device & IMEI</TableCell>
              <TableCell>Problem</TableCell>
              <TableCell>Technician</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Est. / Final</TableCell>
              <TableCell align="right">Action</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pag.pagedRows.map((job: any) => (
              <TableRow key={job.id} hover>
                <TableCell sx={{ fontWeight: 700 }}>{job.jobNumber}</TableCell>
                <TableCell>
                  <Typography variant="body2" fontWeight={600}>{job.customer?.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{job.customer?.mobile}</Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{job.deviceBrand} {job.deviceModel}</Typography>
                  <Typography variant="caption" color="text.secondary">{job.imei || job.serialNumber || '-'}</Typography>
                </TableCell>
                <TableCell sx={{ maxWidth: 220 }}>{job.reportedProblem}</TableCell>
                <TableCell>{job.technician?.fullName || 'Unassigned'}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={REPAIR_STATUS_LABELS[job.status as RepairStatus] || job.status}
                    color={
                      job.status === 'DELIVERED'
                        ? 'success'
                        : job.status === 'READY_FOR_DELIVERY'
                          ? 'info'
                          : job.status === 'CANCELLED'
                            ? 'error'
                            : 'warning'
                    }
                  />
                </TableCell>
                <TableCell align="right" className="tabular-nums">
                  {currency}{Number(job.isBilled ? job.finalTotal : job.estimatedCost).toFixed(2)}
                </TableCell>
                <TableCell align="right">
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<Wrench size={14} />}
                    onClick={() => {
                      setSelectedJobId(job.id);
                      setNextStatus(job.status);
                    }}
                  >
                    Manage
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={pag.totalCount}
          page={pag.page}
          rowsPerPage={pag.rowsPerPage}
          onPageChange={pag.onPageChange}
          onRowsPerPageChange={pag.onRowsPerPageChange}
        />
      </GlassCard>

      {/* Register Repair Job Dialog */}
      <Dialog open={newOpen} onClose={() => setNewOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>New Mobile Service / Repair Intake</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} mt={0.2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField select label="Customer" value={newJob.customerId} onChange={(e) => setNewJob({ ...newJob, customerId: e.target.value })} fullWidth required>
                {customers.filter((c: any) => !c.isWalkIn).map((c: any) => (
                  <MenuItem key={c.id} value={c.id}>{c.name} ({c.mobile})</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField select label="Assign Technician" value={newJob.technicianId} onChange={(e) => setNewJob({ ...newJob, technicianId: e.target.value })} fullWidth>
                <MenuItem value="">Unassigned</MenuItem>
                {users.map((u: any) => <MenuItem key={u.id} value={u.id}>{u.fullName} ({u.role?.name})</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Device Brand" value={newJob.deviceBrand} onChange={(e) => setNewJob({ ...newJob, deviceBrand: e.target.value })} fullWidth required />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="Device Model" value={newJob.deviceModel} onChange={(e) => setNewJob({ ...newJob, deviceModel: e.target.value })} fullWidth required />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField label="IMEI Number" value={newJob.imei} onChange={(e) => setNewJob({ ...newJob, imei: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <TextField label="Reported Problem" value={newJob.reportedProblem} onChange={(e) => setNewJob({ ...newJob, reportedProblem: e.target.value })} fullWidth required multiline rows={2} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Physical Condition at Intake" value={newJob.physicalCondition} onChange={(e) => setNewJob({ ...newJob, physicalCondition: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label="Accessories Received (SIM tray, case...)" value={newJob.accessoriesReceived} onChange={(e) => setNewJob({ ...newJob, accessoriesReceived: e.target.value })} fullWidth />
            </Grid>
            <Grid size={{ xs: 4 }}>
              <NumberField label="Estimated Cost" value={newJob.estimatedCost} onValueChange={(v) => setNewJob({ ...newJob, estimatedCost: v })} fullWidth />
            </Grid>
            <Grid size={{ xs: 4 }}>
              <NumberField label="Advance Paid" value={newJob.advancePaid} onValueChange={(v) => setNewJob({ ...newJob, advancePaid: v })} fullWidth />
            </Grid>
            <Grid size={{ xs: 4 }}>
              <TextField type="date" label="Expected Delivery" value={newJob.expectedDeliveryDate} onChange={(e) => setNewJob({ ...newJob, expectedDeliveryDate: e.target.value })} fullWidth InputLabelProps={{ shrink: true }} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createJobMutation.mutate()} disabled={createJobMutation.isPending}>
            Register Job
          </Button>
        </DialogActions>
      </Dialog>

      {/* Manage Repair Job Detail Dialog */}
      <Dialog open={Boolean(selectedJobId)} onClose={() => setSelectedJobId(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Repair Job — {jobDetail?.jobNumber}</span>
          {jobDetail && (
            <Button size="small" startIcon={<Printer size={15} />} onClick={() => printIntakeReceipt(jobDetail.id)}>
              Print Intake Receipt
            </Button>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {jobDetail && (
            <Stack spacing={2.5}>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="subtitle2">Customer: {jobDetail.customer?.name} ({jobDetail.customer?.mobile})</Typography>
                  <Typography variant="body2">Device: {jobDetail.deviceBrand} {jobDetail.deviceModel} (IMEI: {jobDetail.imei || 'N/A'})</Typography>
                  <Typography variant="body2" color="text.secondary">Issue: {jobDetail.reportedProblem}</Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="body2">Advance Paid: <strong>{currency}{Number(jobDetail.advancePaid).toFixed(2)}</strong></Typography>
                  <Typography variant="body2">Parts Total: <strong>{currency}{Number(jobDetail.partsTotal).toFixed(2)}</strong></Typography>
                  <Typography variant="body2">Status: <Chip size="small" color="primary" label={REPAIR_STATUS_LABELS[jobDetail.status as RepairStatus]} /></Typography>
                </Grid>
              </Grid>

              <Divider />

              {/* Workflow Status Update */}
              <Box>
                <Typography variant="subtitle2" mb={1}>Update Repair Workflow Status</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    select
                    size="small"
                    label="Status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as RepairStatus)}
                    sx={{ minWidth: 230 }}
                  >
                    {REPAIR_STATUSES.map((st) => (
                      <MenuItem key={st} value={st}>{REPAIR_STATUS_LABELS[st]}</MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    size="small"
                    label="Technician / Progress Note"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    fullWidth
                  />
                  <Button variant="contained" onClick={() => statusMutation.mutate()} disabled={statusMutation.isPending}>
                    Update
                  </Button>
                </Stack>
              </Box>

              {/* Spare Parts */}
              <Box>
                <Typography variant="subtitle2" mb={1}>Spare Parts Used (Deducted from Inventory)</Typography>
                {!jobDetail.isBilled && (
                  <Stack direction="row" spacing={1.5} mb={1.5}>
                    <TextField
                      select
                      size="small"
                      label="Spare Part"
                      value={partForm.productId}
                      onChange={(e) => setPartForm({ ...partForm, productId: e.target.value })}
                      fullWidth
                    >
                      {products.filter((p: any) => p.stockQty > 0 && !p.trackImei).map((p: any) => (
                        <MenuItem key={p.id} value={p.id}>
                          {p.name} ({currency}{Number(p.sellingPrice)}) — Stock: {p.stockQty}
                        </MenuItem>
                      ))}
                    </TextField>
                    <NumberField
                      size="small"
                      label="Qty"
                      allowDecimal={false}
                      min={1}
                      value={partForm.quantity}
                      onValueChange={(v) => setPartForm({ ...partForm, quantity: Math.max(1, v) })}
                      sx={{ width: 90 }}
                    />
                    <Button variant="outlined" onClick={() => addPartMutation.mutate()} disabled={!partForm.productId}>
                      Add Part
                    </Button>
                  </Stack>
                )}
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Part</TableCell>
                      <TableCell align="right">Qty</TableCell>
                      <TableCell align="right">Price</TableCell>
                      <TableCell align="right">Total</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(jobDetail.parts || []).map((part: any) => (
                      <TableRow key={part.id}>
                        <TableCell>{part.partName}</TableCell>
                        <TableCell align="right">{part.quantity}</TableCell>
                        <TableCell align="right">{currency}{Number(part.unitPrice).toFixed(2)}</TableCell>
                        <TableCell align="right">{currency}{Number(part.lineTotal).toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>

              {/* Service Billing */}
              <Divider />
              {jobDetail.isBilled && jobDetail.invoice ? (
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography color="success.main" fontWeight={700}>
                    Billed on Invoice {jobDetail.invoice.invoiceNumber} — Total {currency}{Number(jobDetail.invoice.grandTotal).toFixed(2)}
                  </Typography>
                  <Button variant="contained" onClick={() => setGeneratedInvoice(jobDetail.invoice)}>
                    View / Print Service Invoice
                  </Button>
                </Stack>
              ) : (
                <Box>
                  <Typography variant="subtitle2" mb={1}>Generate Final Service Invoice</Typography>
                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 6, sm: 3 }}>
                      <NumberField size="small" label="Labour Charge" value={billForm.labourCharge} onValueChange={(v) => setBillForm({ ...billForm, labourCharge: v })} fullWidth />
                    </Grid>
                    <Grid size={{ xs: 6, sm: 3 }}>
                      <NumberField size="small" label="Service Fee" value={billForm.serviceCharge} onValueChange={(v) => setBillForm({ ...billForm, serviceCharge: v })} fullWidth />
                    </Grid>
                    <Grid size={{ xs: 6, sm: 3 }}>
                      <NumberField size="small" label="Discount" value={billForm.discountAmount} onValueChange={(v) => setBillForm({ ...billForm, discountAmount: v })} fullWidth />
                    </Grid>
                    <Grid size={{ xs: 6, sm: 3 }}>
                      <NumberField size="small" label="Paying Now" value={billForm.amountPaidNow} onValueChange={(v) => setBillForm({ ...billForm, amountPaidNow: v })} fullWidth />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <FormControlLabel
                        control={<Switch checked={billForm.markDelivered} onChange={(e) => setBillForm({ ...billForm, markDelivered: e.target.checked })} />}
                        label="Mark Device Delivered"
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }} sx={{ textAlign: 'right' }}>
                      <Button
                        variant="contained"
                        startIcon={<Receipt size={16} />}
                        onClick={() => billMutation.mutate()}
                        disabled={billMutation.isPending}
                      >
                        Generate Service Invoice
                      </Button>
                    </Grid>
                  </Grid>
                </Box>
              )}
            </Stack>
          )}
        </DialogContent>
      </Dialog>

      <InvoicePreviewDialog
        open={Boolean(generatedInvoice)}
        invoice={generatedInvoice}
        onClose={() => setGeneratedInvoice(null)}
      />
    </Stack>
  );
};
