import React, { useRef, useState } from 'react';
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
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Switch,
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
import { Camera, CheckCircle2, Clock, Plus, Printer, Receipt, Wrench } from 'lucide-react';
import { REPAIR_STATUS_LABELS, REPAIR_STATUSES, RepairStatus, formatImeiInput } from '@mobileshop/shared';
import { apiClient, getApiBaseUrl } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { InvoicePreviewDialog } from '../components/InvoicePreviewDialog';
import { CameraBarcodeDialog } from '../components/CameraBarcodeDialog';
import { NumberField } from '../components/NumberField';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { DataColumn, DataTable } from '../components/DataTable';
import { RecordDrawer } from '../components/RecordDrawer';
import { useShortcutListener } from '../utils/shortcuts';

const WORKFLOW_STEPS = REPAIR_STATUSES.filter((s) => s !== 'CANCELLED');

export const RepairsPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { settings, branchId, token } = useAppStore();
  const currency = settings?.currencySymbol || '₹';
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [imeiCamOpen, setImeiCamOpen] = useState(false);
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

  const { data: jobs = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['repairs', branchId, statusFilter],
    queryFn: async () => {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      return (await apiClient.get(`/repairs${qs}`)).data.data;
    },
  });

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

  useShortcutListener(
    {
      search: () => searchRef.current?.focus(),
      'new-record': () => setNewOpen(true),
      escape: () => {
        setNewOpen(false);
        setSelectedJobId(null);
        setGeneratedInvoice(null);
      },
    },
    []
  );

  const createJobMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/repairs', newJob)).data.data,
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['repairs'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setNewOpen(false);
      setSelectedJobId(created.id);
      setNextStatus(created.status);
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
      showToast('Repair progress updated.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const addPartMutation = useMutation({
    mutationFn: async () => (await apiClient.post(`/repairs/${selectedJobId}/parts`, partForm)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['repair-detail', selectedJobId] });
      qc.invalidateQueries({ queryKey: ['products-list'] });
      setPartForm({ productId: '', quantity: 1 });
      showToast('Spare part added & deducted from inventory.', 'success');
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

  const activeCount = jobs.filter((j: any) => !['DELIVERED', 'CANCELLED'].includes(j.status)).length;
  const readyCount = jobs.filter((j: any) => j.status === 'READY_FOR_DELIVERY').length;
  const deliveredCount = jobs.filter((j: any) => j.status === 'DELIVERED').length;

  const columns: DataColumn<any>[] = [
    {
      id: 'jobNumber',
      label: 'Job #',
      sortable: true,
      sortValue: (j) => j.jobNumber,
      exportValue: (j) => j.jobNumber,
      render: (j) => <Typography variant="body2" fontWeight={700}>{j.jobNumber}</Typography>,
    },
    {
      id: 'customer',
      label: 'Customer',
      sortable: true,
      sortValue: (j) => j.customer?.name || '',
      exportValue: (j) => `${j.customer?.name || ''} (${j.customer?.mobile || ''})`,
      render: (j) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>{j.customer?.name}</Typography>
          <Typography variant="caption" color="text.secondary">{j.customer?.mobile}</Typography>
        </Box>
      ),
    },
    {
      id: 'device',
      label: 'Device & IMEI',
      sortable: true,
      sortValue: (j) => `${j.deviceBrand} ${j.deviceModel}`,
      exportValue: (j) => `${j.deviceBrand} ${j.deviceModel} ${j.imei || ''}`,
      render: (j) => (
        <Box>
          <Typography variant="body2">{j.deviceBrand} {j.deviceModel}</Typography>
          <Typography variant="caption" color="text.secondary">{j.imei || j.serialNumber || '-'}</Typography>
        </Box>
      ),
    },
    {
      id: 'problem',
      label: 'Reported Issue',
      exportValue: (j) => j.reportedProblem,
      render: (j) => <Typography variant="body2" sx={{ maxWidth: 220 }} noWrap>{j.reportedProblem}</Typography>,
    },
    {
      id: 'technician',
      label: 'Technician',
      sortable: true,
      sortValue: (j) => j.technician?.fullName || 'Unassigned',
      exportValue: (j) => j.technician?.fullName || 'Unassigned',
      render: (j) => j.technician?.fullName || 'Unassigned',
    },
    {
      id: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (j) => j.status,
      exportValue: (j) => REPAIR_STATUS_LABELS[j.status as RepairStatus] || j.status,
      render: (j) => (
        <Chip
          size="small"
          label={REPAIR_STATUS_LABELS[j.status as RepairStatus] || j.status}
          color={
            j.status === 'DELIVERED'
              ? 'success'
              : j.status === 'READY_FOR_DELIVERY'
                ? 'info'
                : j.status === 'CANCELLED'
                  ? 'error'
                  : 'warning'
          }
        />
      ),
    },
    {
      id: 'amount',
      label: 'Est. / Final',
      align: 'right',
      sortable: true,
      sortValue: (j) => Number(j.isBilled ? j.finalTotal : j.estimatedCost),
      exportValue: (j) => Number(j.isBilled ? j.finalTotal : j.estimatedCost),
      render: (j) => (
        <Typography variant="body2" className="tabular-nums" fontWeight={600}>
          {currency}{Number(j.isBilled ? j.finalTotal : j.estimatedCost).toFixed(2)}
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: 'Action',
      align: 'right',
      render: (j) => (
        <Button
          size="small"
          variant="outlined"
          startIcon={<Wrench size={14} />}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedJobId(j.id);
            setNextStatus(j.status);
          }}
        >
          Manage
        </Button>
      ),
    },
  ];

  const activeStepIdx = jobDetail ? Math.max(0, WORKFLOW_STEPS.indexOf(jobDetail.status)) : 0;

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Mobile Repair & Servicing"
        subtitle="Track device intake, visual repair progress, spare part stock, and final GST service billing"
        actions={
          <Button variant="contained" startIcon={<Plus size={18} />} onClick={() => setNewOpen(true)}>
            New Service Request (Ctrl+N)
          </Button>
        }
      />

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Active Repair Jobs" value={activeCount} icon={<Wrench size={20} />} color="#D97706" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Ready for Delivery" value={readyCount} icon={<Clock size={20} />} color="#0891B2" />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <StatCard label="Completed & Delivered" value={deliveredCount} icon={<CheckCircle2 size={20} />} color="#059669" />
        </Grid>
      </Grid>

      <DataTable
        rows={jobs}
        columns={columns}
        getRowId={(j) => j.id}
        loading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        searchInputRef={searchRef}
        searchPlaceholder="Search job #, customer name, mobile, or IMEI..."
        searchKeys={(j) => `${j.jobNumber} ${j.customer?.name} ${j.customer?.mobile} ${j.deviceBrand} ${j.deviceModel} ${j.imei || ''}`}
        hasActiveFilter={Boolean(statusFilter)}
        onResetFilters={() => setStatusFilter('')}
        filters={
          <TextField
            select
            size="small"
            label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 210 }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            {REPAIR_STATUSES.map((st) => (
              <MenuItem key={st} value={st}>{REPAIR_STATUS_LABELS[st]}</MenuItem>
            ))}
          </TextField>
        }
        onRowClick={(job) => {
          setSelectedJobId(job.id);
          setNextStatus(job.status);
        }}
        exportTitle="Mobile Servicing Jobs"
        exportFileName="mobileshop-repairs"
        emptyIllustration="servicing"
        emptyTitle="No service requests yet"
        emptyDescription="Create a service request to start tracking mobile repairs, spare parts, and customer updates."
        emptyActionLabel="New Service Request"
        onEmptyAction={() => setNewOpen(true)}
      />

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
              <TextField
                label="IMEI Number"
                value={newJob.imei}
                onChange={(e) => setNewJob({ ...newJob, imei: formatImeiInput(e.target.value) })}
                fullWidth
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <Tooltip title="Scan IMEI Barcode with Camera">
                        <IconButton size="small" edge="end" onClick={() => setImeiCamOpen(true)}>
                          <Camera size={16} />
                        </IconButton>
                      </Tooltip>
                    </InputAdornment>
                  ),
                }}
              />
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

      {/* Slide-over Service Progress & Billing Workspace */}
      <RecordDrawer
        open={Boolean(selectedJobId)}
        onClose={() => setSelectedJobId(null)}
        title={jobDetail ? `Service Job ${jobDetail.jobNumber}` : 'Service Details'}
        subtitle={jobDetail ? `${jobDetail.deviceBrand} ${jobDetail.deviceModel} • ${jobDetail.customer?.name}` : undefined}
        width={680}
        actions={
          jobDetail && (
            <Button size="small" variant="outlined" startIcon={<Printer size={15} />} onClick={() => printIntakeReceipt(jobDetail.id)}>
              Print Intake Receipt
            </Button>
          )
        }
      >
        {jobDetail && (
          <Stack spacing={2.5}>
            {/* Visual Service Progress Tracker */}
            {jobDetail.status !== 'CANCELLED' && (
              <GlassCard sx={{ p: 2, overflowX: 'auto' }}>
                <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={1.5}>
                  SERVICE PROGRESS TRACKER
                </Typography>
                <Stepper activeStep={activeStepIdx} alternativeLabel sx={{ minWidth: 580 }}>
                  {WORKFLOW_STEPS.map((st) => (
                    <Step key={st}>
                      <StepLabel sx={{ '& .MuiStepLabel-label': { fontSize: '0.67rem' } }}>
                        {REPAIR_STATUS_LABELS[st].replace('Waiting for ', '')}
                      </StepLabel>
                    </Step>
                  ))}
                </Stepper>
              </GlassCard>
            )}

            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="subtitle2">Customer: {jobDetail.customer?.name} ({jobDetail.customer?.mobile})</Typography>
                <Typography variant="body2">IMEI / Serial: {jobDetail.imei || jobDetail.serialNumber || 'N/A'}</Typography>
                <Typography variant="body2" color="text.secondary">Issue: {jobDetail.reportedProblem}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="body2">Advance Paid: <strong>{currency}{Number(jobDetail.advancePaid).toFixed(2)}</strong></Typography>
                <Typography variant="body2">Parts Total: <strong>{currency}{Number(jobDetail.partsTotal).toFixed(2)}</strong></Typography>
                <Typography variant="body2">Current Stage: <Chip size="small" color="primary" label={REPAIR_STATUS_LABELS[jobDetail.status as RepairStatus]} /></Typography>
              </Grid>
            </Grid>

            <Divider />

            {/* Workflow Status Update */}
            <Box>
              <Typography variant="subtitle2" mb={1}>Update Service Stage</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                <TextField
                  select
                  size="small"
                  label="Status"
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as RepairStatus)}
                  sx={{ minWidth: 210 }}
                >
                  {REPAIR_STATUSES.map((st) => (
                    <MenuItem key={st} value={st}>{REPAIR_STATUS_LABELS[st]}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  size="small"
                  label="Technician Note"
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
              <Typography variant="subtitle2" mb={1}>Spare Parts Consumed (Auto-deducted from Stock)</Typography>
              {!jobDetail.isBilled && (
                <Stack direction="row" spacing={1.25} mb={1.5}>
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
                    sx={{ width: 84 }}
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
                  {(jobDetail.parts || []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} align="center">No spare parts added</TableCell>
                    </TableRow>
                  ) : (
                    (jobDetail.parts || []).map((part: any) => (
                      <TableRow key={part.id}>
                        <TableCell>{part.partName}</TableCell>
                        <TableCell align="right">{part.quantity}</TableCell>
                        <TableCell align="right">{currency}{Number(part.unitPrice).toFixed(2)}</TableCell>
                        <TableCell align="right">{currency}{Number(part.lineTotal).toFixed(2)}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Box>

            {/* Service History Timeline */}
            {(jobDetail.statusHistory || []).length > 0 && (
              <Box>
                <Typography variant="subtitle2" mb={1}>Service History Timeline</Typography>
                <Stack spacing={1}>
                  {jobDetail.statusHistory.map((h: any) => (
                    <Box key={h.id} sx={{ p: 1.25, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Chip size="small" label={REPAIR_STATUS_LABELS[h.toStatus as RepairStatus] || h.toStatus} />
                        <Typography variant="caption" color="text.secondary">
                          {new Date(h.createdAt).toLocaleString('en-IN')}
                        </Typography>
                      </Stack>
                      {h.notes && (
                        <Typography variant="body2" color="text.secondary" mt={0.5}>
                          {h.notes}
                        </Typography>
                      )}
                    </Box>
                  ))}
                </Stack>
              </Box>
            )}

            <Divider />

            {/* Service Billing */}
            {jobDetail.isBilled && jobDetail.invoice ? (
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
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
      </RecordDrawer>

      <InvoicePreviewDialog
        open={Boolean(generatedInvoice)}
        invoice={generatedInvoice}
        onClose={() => setGeneratedInvoice(null)}
      />

      <CameraBarcodeDialog
        open={imeiCamOpen}
        onClose={() => setImeiCamOpen(false)}
        title="Scan Repair Device IMEI"
        onDetect={(raw) => {
          const clean = formatImeiInput(raw);
          setNewJob((j) => ({ ...j, imei: clean }));
          showToast(`IMEI captured: ${clean}`, 'success');
        }}
      />
    </Stack>
  );
};
