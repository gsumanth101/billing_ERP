import React, { useState } from 'react';
import {
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Grid2 as Grid,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus, Shield } from 'lucide-react';
import {
  collapseWhitespace,
  formatPhoneInput,
  formatUsernameInput,
  validatePassword,
  validatePhone,
  validateUsername,
} from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { useShortcutListener } from '../utils/shortcuts';

export const UsersPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [tab, setTab] = useState(0);

  const [userOpen, setUserOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    username: '',
    fullName: '',
    email: '',
    phone: '',
    password: '',
    roleId: '',
  });

  const [roleOpen, setRoleOpen] = useState(false);
  const [roleForm, setRoleForm] = useState({
    name: '',
    description: '',
    permissions: [] as string[],
  });

  const [resetTarget, setResetTarget] = useState<{ id: string; fullName: string; username: string } | null>(null);
  const [resetPwd, setResetPwd] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ['users-list'],
    queryFn: async () => (await apiClient.get('/users')).data.data,
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['roles-list'],
    queryFn: async () => (await apiClient.get('/roles')).data.data,
  });

  const { data: allPermissions = [] } = useQuery({
    queryKey: ['permissions-all'],
    queryFn: async () => (await apiClient.get('/permissions')).data.data as string[],
  });

  const { data: loginHistory = [], isLoading: loginsLoading } = useQuery({
    queryKey: ['login-history'],
    queryFn: async () => (await apiClient.get('/audit/logins')).data.data,
    enabled: tab === 2,
  });

  const { data: auditLogs = [], isLoading: auditLoading } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await apiClient.get('/audit/logs')).data.data,
    enabled: tab === 3,
  });

  useShortcutListener(
    {
      'new-record': () => {
        setUserForm({ ...userForm, roleId: roles[0]?.id || '' });
        setUserOpen(true);
      },
      escape: () => {
        setUserOpen(false);
        setRoleOpen(false);
      },
    },
    [roles]
  );

  const createUserMutation = useMutation({
    mutationFn: async () => {
      const fullName = collapseWhitespace(userForm.fullName);
      if (fullName.length < 2) throw new Error('Full Name must be at least 2 characters.');
      const uErr = validateUsername(userForm.username);
      if (uErr) throw new Error(uErr);
      const pErr = validatePassword(userForm.password, 6);
      if (pErr) throw new Error(pErr);
      const phErr = userForm.phone ? validatePhone(userForm.phone, false) : '';
      if (phErr) throw new Error(phErr);
      return (
        await apiClient.post('/users', {
          ...userForm,
          fullName,
          username: formatUsernameInput(userForm.username),
          phone: userForm.phone.trim(),
        })
      ).data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users-list'] });
      setUserOpen(false);
      setUserForm({ username: '', fullName: '', email: '', phone: '', password: '', roleId: '' });
      showToast('Employee account created.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const resetUserPwdMutation = useMutation({
    mutationFn: async () => {
      if (!resetTarget) throw new Error('No user selected.');
      const pErr = validatePassword(resetPwd, 6);
      if (pErr) throw new Error(pErr);
      if (resetPwd !== resetConfirm) throw new Error('Passwords do not match.');
      return (await apiClient.put(`/users/${resetTarget.id}`, { password: resetPwd })).data.data;
    },
    onSuccess: () => {
      showToast(`Password reset for @${resetTarget?.username}.`, 'success');
      setResetTarget(null);
      setResetPwd('');
      setResetConfirm('');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const toggleUserActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) =>
      (await apiClient.put(`/users/${id}`, { isActive })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users-list'] });
      showToast('User status updated.', 'info');
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/roles', roleForm)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['roles-list'] });
      setRoleOpen(false);
      setRoleForm({ name: '', description: '', permissions: [] });
      showToast('Custom role created.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const userCols: DataColumn<any>[] = [
    { id: 'fullName', label: 'Full Name', sortable: true, sortValue: (u) => u.fullName, exportValue: (u) => u.fullName, render: (u) => <Typography variant="body2" fontWeight={600}>{u.fullName}</Typography> },
    { id: 'username', label: 'Username', exportValue: (u) => u.username, render: (u) => `@${u.username}` },
    { id: 'role', label: 'Role', exportValue: (u) => u.role?.name || '-', render: (u) => <Chip size="small" label={u.role?.name} color="primary" variant="outlined" /> },
    { id: 'branch', label: 'Branch', exportValue: (u) => u.branch?.name || '-', render: (u) => u.branch?.name },
    { id: 'lastLogin', label: 'Last Login', exportValue: (u) => u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : 'Never', render: (u) => u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : 'Never' },
    {
      id: 'active',
      label: 'Active',
      render: (u) => (
        <Switch size="small" checked={u.isActive} onChange={(e) => toggleUserActiveMutation.mutate({ id: u.id, isActive: e.target.checked })} />
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (u) => (
        <Tooltip title="Reset Password (Forgot Password Support)">
          <IconButton
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              setResetTarget({ id: u.id, fullName: u.fullName, username: u.username });
              setResetPwd('');
              setResetConfirm('');
            }}
          >
            <KeyRound size={16} />
          </IconButton>
        </Tooltip>
      ),
    },
  ];

  const roleCols: DataColumn<any>[] = [
    { id: 'name', label: 'Role', exportValue: (r) => r.name, render: (r) => <Typography variant="body2" fontWeight={700}>{r.name}</Typography> },
    { id: 'type', label: 'Type', exportValue: (r) => (r.isSystem ? 'System' : 'Custom'), render: (r) => (r.isSystem ? 'System' : 'Custom') },
    { id: 'users', label: 'Users', align: 'right', exportValue: (r) => r._count?.users ?? 0, render: (r) => r._count?.users ?? 0 },
    { id: 'perms', label: 'Granted Permissions', render: (r) => <Chip size="small" label={`${r.permissions?.length || 0} permissions`} /> },
  ];

  const loginCols: DataColumn<any>[] = [
    { id: 'time', label: 'Time', exportValue: (h) => new Date(h.createdAt).toLocaleString('en-IN'), render: (h) => new Date(h.createdAt).toLocaleString('en-IN') },
    { id: 'username', label: 'Username', exportValue: (h) => h.username, render: (h) => h.username },
    { id: 'status', label: 'Status', exportValue: (h) => (h.success ? 'SUCCESS' : 'FAILED'), render: (h) => <Chip size="small" label={h.success ? 'SUCCESS' : 'FAILED'} color={h.success ? 'success' : 'error'} /> },
    { id: 'reason', label: 'IP / Reason', exportValue: (h) => h.reason || h.ipAddress || '-', render: (h) => h.reason || h.ipAddress || '-' },
  ];

  const auditCols: DataColumn<any>[] = [
    { id: 'time', label: 'Time', exportValue: (a) => new Date(a.createdAt).toLocaleString('en-IN'), render: (a) => new Date(a.createdAt).toLocaleString('en-IN') },
    { id: 'user', label: 'User', exportValue: (a) => a.user?.fullName || 'System', render: (a) => a.user?.fullName || 'System' },
    { id: 'action', label: 'Action', exportValue: (a) => a.action, render: (a) => <Chip size="small" label={a.action} variant="outlined" /> },
    { id: 'entity', label: 'Entity', exportValue: (a) => `${a.entityType} ${a.entityId || ''}`, render: (a) => `${a.entityType} ${a.entityId ? `(${a.entityId.slice(0, 8)})` : ''}` },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Employees, Roles & Audit Logs"
        subtitle="Manage staff accounts, role-based permissions, sign-in history, and store activity logs"
        actions={
          <>
            <Button variant="outlined" startIcon={<Shield size={16} />} onClick={() => setRoleOpen(true)}>
              New Custom Role
            </Button>
            <Button
              variant="contained"
              startIcon={<Plus size={18} />}
              onClick={() => {
                setUserForm({ ...userForm, roleId: roles[0]?.id || '' });
                setUserOpen(true);
              }}
            >
              Add Employee (Ctrl+N)
            </Button>
          </>
        }
      />

      <GlassCard sx={{ px: 2, pt: 1 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Users & Staff" />
          <Tab label="Roles & Permissions" />
          <Tab label="Login History" />
          <Tab label="Activity Audit Logs" />
        </Tabs>
      </GlassCard>

      {tab === 0 && (
        <DataTable
          rows={users}
          columns={userCols}
          getRowId={(u) => u.id}
          loading={usersLoading}
          searchKeys={(u) => `${u.fullName} ${u.username} ${u.role?.name || ''}`}
          searchPlaceholder="Search staff by name, username, or role..."
          exportTitle="Employees"
          exportFileName="mobileshop-employees"
          emptyIllustration="employees"
          emptyTitle="No staff accounts found"
          emptyDescription="Add cashiers, managers, or technicians with tailored permissions."
        />
      )}

      {tab === 1 && (
        <DataTable
          rows={roles}
          columns={roleCols}
          getRowId={(r) => r.id}
          searchKeys={(r) => r.name}
          searchPlaceholder="Search roles..."
          emptyIllustration="employees"
        />
      )}

      {tab === 2 && (
        <DataTable
          rows={loginHistory}
          columns={loginCols}
          getRowId={(h) => h.id}
          loading={loginsLoading}
          searchKeys={(h) => `${h.username} ${h.reason || ''}`}
          searchPlaceholder="Search login history..."
          exportTitle="Login History"
          exportFileName="mobileshop-login-history"
          emptyIllustration="employees"
        />
      )}

      {tab === 3 && (
        <DataTable
          rows={auditLogs}
          columns={auditCols}
          getRowId={(a) => a.id}
          loading={auditLoading}
          searchKeys={(a) => `${a.action} ${a.entityType} ${a.user?.fullName || ''}`}
          searchPlaceholder="Search activity audit logs..."
          exportTitle="Audit Logs"
          exportFileName="mobileshop-audit-logs"
          emptyIllustration="employees"
        />
      )}

      <Dialog open={userOpen} onClose={() => setUserOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Create Employee Login</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField
              label="Full Name"
              value={userForm.fullName}
              onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
              onBlur={() => setUserForm((f) => ({ ...f, fullName: collapseWhitespace(f.fullName) }))}
              required
            />
            <TextField
              label="Username"
              value={userForm.username}
              onChange={(e) => setUserForm({ ...userForm, username: formatUsernameInput(e.target.value) })}
              error={Boolean(userForm.username && validateUsername(userForm.username))}
              helperText={userForm.username ? validateUsername(userForm.username) || 'Lowercase letters, numbers, ., _, -' : 'Lowercase login ID'}
              required
            />
            <TextField
              label="Password"
              type="password"
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              error={Boolean(userForm.password && validatePassword(userForm.password, 6))}
              helperText="Minimum 6 characters"
              required
            />
            <TextField select label="Role" value={userForm.roleId} onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })} required>
              {roles.map((r: any) => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
            </TextField>
            <TextField
              label="Phone"
              value={userForm.phone}
              onChange={(e) => setUserForm({ ...userForm, phone: formatPhoneInput(e.target.value) })}
              error={Boolean(userForm.phone && validatePhone(userForm.phone, false))}
              helperText={userForm.phone ? validatePhone(userForm.phone, false) || undefined : undefined}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUserOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createUserMutation.mutate()} disabled={createUserMutation.isPending}>
            {createUserMutation.isPending ? 'Creating...' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(resetTarget)} onClose={() => setResetTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Reset Password — {resetTarget?.fullName}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <Typography variant="body2" color="text.secondary">
              Set a new sign-in password for <strong>@{resetTarget?.username}</strong>.
            </Typography>
            <TextField
              label="New Password"
              type="password"
              value={resetPwd}
              onChange={(e) => setResetPwd(e.target.value)}
              error={Boolean(resetPwd && validatePassword(resetPwd, 6))}
              helperText="Minimum 6 characters"
              required
              fullWidth
            />
            <TextField
              label="Confirm New Password"
              type="password"
              value={resetConfirm}
              onChange={(e) => setResetConfirm(e.target.value)}
              error={Boolean(resetConfirm && resetConfirm !== resetPwd)}
              helperText={resetConfirm && resetConfirm !== resetPwd ? 'Passwords do not match' : undefined}
              required
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetTarget(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => resetUserPwdMutation.mutate()} disabled={resetUserPwdMutation.isPending}>
            {resetUserPwdMutation.isPending ? 'Resetting...' : 'Reset Password'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={roleOpen} onClose={() => setRoleOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Create Custom Role</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField label="Role Name (e.g. SUPERVISOR)" value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} required />
            <TextField label="Description" value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} />
            <Typography variant="subtitle2">Permissions</Typography>
            <Grid container spacing={1}>
              {allPermissions.map((perm) => (
                <Grid key={perm} size={{ xs: 12, sm: 6, md: 4 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        size="small"
                        checked={roleForm.permissions.includes(perm)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...roleForm.permissions, perm]
                            : roleForm.permissions.filter((p) => p !== perm);
                          setRoleForm({ ...roleForm, permissions: next });
                        }}
                      />
                    }
                    label={<Typography variant="caption">{perm}</Typography>}
                  />
                </Grid>
              ))}
            </Grid>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRoleOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createRoleMutation.mutate()}>Save Role</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
