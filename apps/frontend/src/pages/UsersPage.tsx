import React, { useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield } from 'lucide-react';
import { apiClient } from '../api/client';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { usePagination } from '../hooks/usePagination';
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

  const { data: users = [] } = useQuery({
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

  const { data: loginHistory = [] } = useQuery({
    queryKey: ['login-history'],
    queryFn: async () => (await apiClient.get('/audit/logins')).data.data,
    enabled: tab === 2,
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: async () => (await apiClient.get('/audit/logs')).data.data,
    enabled: tab === 3,
  });

  const userPag = usePagination<any>(users);
  const loginPag = usePagination<any>(loginHistory);
  const auditPag = usePagination<any>(auditLogs);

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
    mutationFn: async () => (await apiClient.post('/users', userForm)).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users-list'] });
      setUserOpen(false);
      setUserForm({ username: '', fullName: '', email: '', phone: '', password: '', roleId: '' });
      showToast('Employee account created.', 'success');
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

  return (
    <Stack spacing={2.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={2}>
        <Box>
          <Typography variant="h4">Employees, Roles & Audit Logs</Typography>
          <Typography variant="body2" color="text.secondary">
            Manage staff logins, custom RBAC roles, login history, and system activity audit trail
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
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
            Add Employee
          </Button>
        </Stack>
      </Stack>

      <GlassCard sx={{ p: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
          <Tab label="Users & Staff" />
          <Tab label="Roles & Permissions" />
          <Tab label="Login History" />
          <Tab label="Activity Logs" />
        </Tabs>

        {tab === 0 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Full Name</TableCell>
                <TableCell>Username</TableCell>
                <TableCell>Role</TableCell>
                <TableCell>Branch</TableCell>
                <TableCell>Last Login</TableCell>
                <TableCell>Active</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {userPag.pagedRows.map((u: any) => (
                <TableRow key={u.id}>
                  <TableCell sx={{ fontWeight: 600 }}>{u.fullName}</TableCell>
                  <TableCell>@{u.username}</TableCell>
                  <TableCell><Chip size="small" label={u.role?.name} color="primary" variant="outlined" /></TableCell>
                  <TableCell>{u.branch?.name}</TableCell>
                  <TableCell>{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}</TableCell>
                  <TableCell>
                    <Switch
                      size="small"
                      checked={u.isActive}
                      onChange={(e) => toggleUserActiveMutation.mutate({ id: u.id, isActive: e.target.checked })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {tab === 0 && (
          <TablePagination
            component="div"
            count={userPag.totalCount}
            page={userPag.page}
            rowsPerPage={userPag.rowsPerPage}
            onPageChange={userPag.onPageChange}
            onRowsPerPageChange={userPag.onRowsPerPageChange}
          />
        )}

        {tab === 1 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Role</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Users</TableCell>
                <TableCell>Granted Permissions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {roles.map((r: any) => (
                <TableRow key={r.id}>
                  <TableCell sx={{ fontWeight: 700 }}>{r.name}</TableCell>
                  <TableCell>{r.isSystem ? 'System' : 'Custom'}</TableCell>
                  <TableCell>{r._count?.users ?? 0}</TableCell>
                  <TableCell>
                    <Chip size="small" label={`${r.permissions?.length || 0} permissions`} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {tab === 2 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>Username</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>IP / Reason</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loginPag.pagedRows.map((h: any) => (
                <TableRow key={h.id}>
                  <TableCell>{new Date(h.createdAt).toLocaleString()}</TableCell>
                  <TableCell>{h.username}</TableCell>
                  <TableCell>
                    <Chip size="small" label={h.success ? 'SUCCESS' : 'FAILED'} color={h.success ? 'success' : 'error'} />
                  </TableCell>
                  <TableCell>{h.reason || h.ipAddress || '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {tab === 2 && (
          <TablePagination
            component="div"
            count={loginPag.totalCount}
            page={loginPag.page}
            rowsPerPage={loginPag.rowsPerPage}
            onPageChange={loginPag.onPageChange}
            onRowsPerPageChange={loginPag.onRowsPerPageChange}
          />
        )}

        {tab === 3 && (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Time</TableCell>
                <TableCell>User</TableCell>
                <TableCell>Action</TableCell>
                <TableCell>Entity</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {auditPag.pagedRows.map((a: any) => (
                <TableRow key={a.id}>
                  <TableCell>{new Date(a.createdAt).toLocaleString()}</TableCell>
                  <TableCell>{a.user?.fullName || 'System'}</TableCell>
                  <TableCell><Chip size="small" label={a.action} variant="outlined" /></TableCell>
                  <TableCell>{a.entityType} {a.entityId ? `(${a.entityId.slice(0, 8)})` : ''}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {tab === 3 && (
          <TablePagination
            component="div"
            count={auditPag.totalCount}
            page={auditPag.page}
            rowsPerPage={auditPag.rowsPerPage}
            onPageChange={auditPag.onPageChange}
            onRowsPerPageChange={auditPag.onRowsPerPageChange}
          />
        )}
      </GlassCard>

      <Dialog open={userOpen} onClose={() => setUserOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Create Employee Login</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField label="Full Name" value={userForm.fullName} onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })} required />
            <TextField label="Username" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} required />
            <TextField label="Password" type="password" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} required />
            <TextField select label="Role" value={userForm.roleId} onChange={(e) => setUserForm({ ...userForm, roleId: e.target.value })} required>
              {roles.map((r: any) => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
            </TextField>
            <TextField label="Phone" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUserOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => createUserMutation.mutate()}>Create</Button>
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
