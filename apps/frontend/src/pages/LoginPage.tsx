import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  Link,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Eye,
  EyeOff,
  FileKey2,
  HelpCircle,
  KeyRound,
  Lock,
  Search,
  Smartphone,
  User,
  UserPlus,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  collapseWhitespace,
  formatPhoneInput,
  formatUsernameInput,
  validateEmail,
  validatePassword,
  validatePhone,
  validateUsername,
} from '@mobileshop/shared';
import { apiClient } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import { GlassCard } from '../components/GlassCard';
import { Illustration } from '../components/Illustration';

export const LoginPage: React.FC<{ shopName?: string }> = ({ shopName }) => {
  const setAuth = useAppStore((s) => s.setAuth);
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');

  // Sign In state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Sign Up state
  const [suFullName, setSuFullName] = useState('');
  const [suUsername, setSuUsername] = useState('');
  const [suPhone, setSuPhone] = useState('');
  const [suEmail, setSuEmail] = useState('');
  const [suRole, setSuRole] = useState<'CASHIER' | 'TECHNICIAN'>('CASHIER');
  const [suPassword, setSuPassword] = useState('');
  const [suConfirmPassword, setSuConfirmPassword] = useState('');
  const [suTried, setSuTried] = useState(false);
  const [suLoading, setSuLoading] = useState(false);
  const [suError, setSuError] = useState('');
  const [suCreated, setSuCreated] = useState<{ token: string; user: any; recoveryKey: string } | null>(null);

  // Forgot Username / Password Recovery Modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [recUsername, setRecUsername] = useState('');
  const [recCode, setRecCode] = useState('');
  const [recContact, setRecContact] = useState('');
  const [recMatches, setRecMatches] = useState<Array<{ username: string; fullName: string; roleName: string }>>([]);
  const [recNewPassword, setRecNewPassword] = useState('');
  const [recConfirmPassword, setRecConfirmPassword] = useState('');
  const [recLoading, setRecLoading] = useState(false);
  const [recLookupLoading, setRecLookupLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [recSuccess, setRecSuccess] = useState('');
  const [pcCodePath, setPcCodePath] = useState('');

  const usernameErr = submitted ? validateUsername(username) : '';
  const passwordErr = submitted && !password ? 'Password is required.' : '';

  const suFullNameErr = suTried && collapseWhitespace(suFullName).length < 2 ? 'Full Name must be at least 2 characters.' : '';
  const suUsernameErr = suTried || suUsername ? validateUsername(suUsername) : '';
  const suPhoneErr = suPhone ? validatePhone(suPhone, false) : '';
  const suEmailErr = suEmail ? validateEmail(suEmail, false) : '';
  const suPwdErr = suTried || suPassword ? validatePassword(suPassword, 6) : '';
  const suConfirmErr = (suTried || suConfirmPassword) && suConfirmPassword !== suPassword ? 'Passwords do not match.' : '';

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError('');
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser || !password) return;

    setLoading(true);
    try {
      const res = await apiClient.post('/auth/login', { username: cleanUser, password });
      setAuth(res.data.data.token, res.data.data.user);
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuTried(true);
    setSuError('');
    if (
      collapseWhitespace(suFullName).length < 2 ||
      validateUsername(suUsername) ||
      suPhoneErr ||
      suEmailErr ||
      validatePassword(suPassword, 6) ||
      suPassword !== suConfirmPassword
    ) {
      return;
    }

    setSuLoading(true);
    try {
      const res = await apiClient.post('/auth/signup', {
        fullName: collapseWhitespace(suFullName),
        username: formatUsernameInput(suUsername),
        phone: suPhone.trim(),
        email: suEmail.trim(),
        roleName: suRole,
        password: suPassword,
      });
      setSuCreated(res.data.data);
    } catch (err: any) {
      setSuError(err.message || 'Sign up failed.');
    } finally {
      setSuLoading(false);
    }
  };

  const handleCreatePcRecoveryFile = async () => {
    setRecError('');
    try {
      const res = await window.electronAPI?.createRecoveryFile?.();
      if (res?.txtPath) {
        setPcCodePath(res.txtPath);
      }
    } catch (err: any) {
      setRecError(err?.message || 'Unable to generate recovery file.');
    }
  };

  const handleFindUsername = async () => {
    setRecError('');
    setRecMatches([]);
    if (!recCode.trim() && !recContact.trim()) {
      setRecError('Enter your Recovery Key, Emergency Code, or registered Mobile / Email first.');
      return;
    }
    setRecLookupLoading(true);
    try {
      const res = await apiClient.post('/auth/forgot-password/find-account', {
        recoveryCode: recCode.trim().toUpperCase(),
        contact: recContact.trim(),
      });
      const list = res.data?.data?.matches || [];
      setRecMatches(list);
      if (list.length === 1) {
        setRecUsername(list[0].username);
      }
    } catch (err: any) {
      setRecError(err.message || 'Could not find a matching username.');
    } finally {
      setRecLookupLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecError('');
    setRecSuccess('');

    if (recUsername.trim()) {
      const uErr = validateUsername(recUsername);
      if (uErr) return setRecError(uErr);
    }
    if (recCode.trim().length < 6) return setRecError('Enter your 6+ character Recovery Key or Emergency Code.');
    const pErr = validatePassword(recNewPassword, 6);
    if (pErr) return setRecError(pErr);
    if (recNewPassword !== recConfirmPassword) return setRecError('New passwords do not match.');

    setRecLoading(true);
    try {
      const res = await apiClient.post('/auth/forgot-password/reset', {
        username: recUsername.trim().toLowerCase(),
        recoveryCode: recCode.trim().toUpperCase(),
        newPassword: recNewPassword,
      });
      const finalUser = res.data?.data?.recoveredUsername || recUsername.trim().toLowerCase();
      setRecSuccess(res.data?.message || `Password reset successfully for @${finalUser}!`);
      setUsername(finalUser);
      setPassword('');
      setAuthTab('signin');
      setRecCode('');
      setRecNewPassword('');
      setRecConfirmPassword('');
    } catch (err: any) {
      setRecError(err.message || 'Failed to reset password.');
    } finally {
      setRecLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        style={{ width: '100%', maxWidth: 860 }}
      >
        <GlassCard sx={{ p: { xs: 3, md: 4 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '0.92fr 1.08fr' }, gap: 4, alignItems: 'center' }}>
          <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 1.5, pr: 2, borderRight: '1px solid', borderColor: 'divider' }}>
            <Illustration name={authTab === 'signup' ? 'employees' : 'pos'} maxWidth={260} height={195} />
            <Typography variant="subtitle1" fontWeight={700}>
              Fast Billing, Inventory &amp; Service
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Offline-ready POS, IMEI tracking, GST invoicing, and local PostgreSQL protection.
            </Typography>
          </Box>

          <Stack spacing={2}>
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
                <Typography variant="h5">{shopName || 'MobileShop ERP'}</Typography>
                <Typography variant="body2" color="text.secondary">
                  POS, Billing &amp; Service Management
                </Typography>
              </Box>
            </Stack>

            <Tabs
              value={authTab}
              onChange={(_, v) => {
                setAuthTab(v);
                setError('');
                setSuError('');
              }}
              variant="fullWidth"
              sx={{ minHeight: 38, borderBottom: '1px solid', borderColor: 'divider' }}
            >
              <Tab value="signin" label="Sign In" sx={{ minHeight: 38 }} />
              <Tab value="signup" label="Create Account (Sign Up)" sx={{ minHeight: 38 }} />
            </Tabs>

            {authTab === 'signin' ? (
              <Stack spacing={2} component="form" noValidate onSubmit={handleSignIn}>
                {error && <Alert severity="error">{error}</Alert>}

                <TextField
                  label="Username"
                  placeholder="e.g. admin"
                  value={username}
                  onChange={(e) => setUsername(formatUsernameInput(e.target.value))}
                  error={Boolean(usernameErr)}
                  helperText={usernameErr || undefined}
                  required
                  autoFocus
                  fullWidth
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <User size={16} />
                      </InputAdornment>
                    ),
                  }}
                />

                <TextField
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={Boolean(passwordErr)}
                  helperText={passwordErr || undefined}
                  required
                  fullWidth
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Lock size={16} />
                      </InputAdornment>
                    ),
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

                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="caption" color="text.secondary">
                    Case-insensitive username
                  </Typography>
                  <Link
                    component="button"
                    type="button"
                    variant="caption"
                    fontWeight={600}
                    underline="hover"
                    onClick={() => {
                      setRecUsername(username);
                      setRecError('');
                      setRecSuccess('');
                      setRecMatches([]);
                      setForgotOpen(true);
                    }}
                  >
                    Forgot username or password?
                  </Link>
                </Stack>

                <Button type="submit" variant="contained" size="large" disabled={loading} fullWidth>
                  {loading ? 'Signing in...' : 'Sign In'}
                </Button>
              </Stack>
            ) : suCreated ? (
              <Stack spacing={2}>
                <Alert severity="success">
                  Account created for <strong>@{suCreated.user.username}</strong> ({suCreated.user.roleName})!
                </Alert>
                <Alert severity="info">
                  <Typography variant="subtitle2" fontWeight={700}>
                    Save Your Offline Recovery Key: {suCreated.recoveryKey}
                  </Typography>
                  <Typography variant="caption" display="block">
                    Write this key down — you can recover both your username and password offline using it.
                  </Typography>
                </Alert>
                <Button
                  variant="contained"
                  size="large"
                  onClick={() => setAuth(suCreated.token, suCreated.user)}
                  fullWidth
                >
                  Save &amp; Continue to Workspace
                </Button>
              </Stack>
            ) : (
              <Stack spacing={1.5} component="form" noValidate onSubmit={handleSignUp}>
                {suError && <Alert severity="error">{suError}</Alert>}
                <TextField
                  size="small"
                  label="Full Name"
                  placeholder="e.g. Ravi Kumar"
                  value={suFullName}
                  onChange={(e) => setSuFullName(e.target.value)}
                  onBlur={() => setSuFullName((v) => collapseWhitespace(v))}
                  error={Boolean(suFullNameErr)}
                  helperText={suFullNameErr || undefined}
                  required
                  fullWidth
                />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    size="small"
                    label="Username"
                    placeholder="e.g. ravi.pos"
                    value={suUsername}
                    onChange={(e) => setSuUsername(formatUsernameInput(e.target.value))}
                    error={Boolean(suUsernameErr)}
                    helperText={suUsernameErr || 'Lowercase letters, digits, ., _, -'}
                    required
                    fullWidth
                  />
                  <TextField
                    select
                    size="small"
                    label="Staff Role"
                    value={suRole}
                    onChange={(e) => setSuRole(e.target.value as 'CASHIER' | 'TECHNICIAN')}
                    fullWidth
                  >
                    <MenuItem value="CASHIER">Cashier (POS &amp; Billing)</MenuItem>
                    <MenuItem value="TECHNICIAN">Technician (Servicing)</MenuItem>
                  </TextField>
                </Stack>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    size="small"
                    label="Mobile Number (Optional)"
                    value={suPhone}
                    onChange={(e) => setSuPhone(formatPhoneInput(e.target.value))}
                    error={Boolean(suPhoneErr)}
                    helperText={suPhoneErr || undefined}
                    fullWidth
                  />
                  <TextField
                    size="small"
                    label="Email (Optional)"
                    value={suEmail}
                    onChange={(e) => setSuEmail(e.target.value.trim())}
                    error={Boolean(suEmailErr)}
                    helperText={suEmailErr || undefined}
                    fullWidth
                  />
                </Stack>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    size="small"
                    label="Password"
                    type="password"
                    value={suPassword}
                    onChange={(e) => setSuPassword(e.target.value)}
                    error={Boolean(suPwdErr)}
                    helperText={suPwdErr || 'Minimum 6 characters'}
                    required
                    fullWidth
                  />
                  <TextField
                    size="small"
                    label="Confirm Password"
                    type="password"
                    value={suConfirmPassword}
                    onChange={(e) => setSuConfirmPassword(e.target.value)}
                    error={Boolean(suConfirmErr)}
                    helperText={suConfirmErr || undefined}
                    required
                    fullWidth
                  />
                </Stack>
                <Typography variant="caption" color="text.secondary">
                  Note: Store Owner / Admin permissions are granted only by an existing Administrator in Employees &amp; Users.
                </Typography>
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  startIcon={<UserPlus size={17} />}
                  disabled={suLoading}
                  fullWidth
                >
                  {suLoading ? 'Creating Account...' : 'Create Account'}
                </Button>
              </Stack>
            )}
          </Stack>
        </GlassCard>
      </motion.div>

      <Dialog open={forgotOpen} onClose={() => setForgotOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center">
            <KeyRound size={18} />
            <span>Forgot Username or Password — Offline Recovery</span>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} component="form" id="forgot-password-form" onSubmit={handleResetPassword}>
            <Alert severity="info" icon={<HelpCircle size={18} />}>
              <Typography variant="caption" display="block" fontWeight={700}>
                Staff / Cashiers / Technicians
              </Typography>
              <Typography variant="caption" display="block" mb={0.75}>
                Your Store Owner / Admin can view your <strong>@username</strong> and use <strong>Employees &amp; Users → Reset Password</strong>.
              </Typography>
              <Typography variant="caption" display="block" fontWeight={700}>
                Forgot Both Your Username &amp; Password? (Offline Recovery)
              </Typography>
              <Typography variant="caption" display="block">
                Leave Username blank — use your <strong>Recovery Key</strong>, <strong>Registered Phone/Email</strong>, or generate a <strong>Local Code File</strong> below to look up your username and reset your password.
              </Typography>
            </Alert>

            {window.electronAPI?.createRecoveryFile && (
              <Box sx={{ p: 1.5, borderRadius: 2, border: '1px dashed', borderColor: 'divider', bgcolor: 'action.hover' }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5}>
                  <Box>
                    <Typography variant="caption" fontWeight={700} display="block">
                      Lost password, username, and Recovery Key?
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Creates a 15-minute one-time code file inside your Windows User AppData folder.
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<FileKey2 size={15} />}
                    onClick={handleCreatePcRecoveryFile}
                    sx={{ flexShrink: 0 }}
                  >
                    Create Local Code File
                  </Button>
                </Stack>
                {pcCodePath && (
                  <Alert severity="success" sx={{ mt: 1.25 }}>
                    <Typography variant="caption">
                      Recovery code saved to: <strong>{pcCodePath}</strong>. Open it in Notepad and paste the code below.
                    </Typography>
                  </Alert>
                )}
              </Box>
            )}

            <Box sx={{ p: 1.5, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
              <Typography variant="caption" fontWeight={700} display="block" mb={1}>
                Step 1 (Optional): Forgot Your Username? Look It Up
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  size="small"
                  label="Registered Mobile or Email"
                  placeholder="Optional if using Recovery Key below"
                  value={recContact}
                  onChange={(e) => setRecContact(e.target.value)}
                  fullWidth
                />
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Search size={14} />}
                  onClick={handleFindUsername}
                  disabled={recLookupLoading}
                  sx={{ flexShrink: 0 }}
                >
                  {recLookupLoading ? 'Searching...' : 'Find My Username'}
                </Button>
              </Stack>
              {recMatches.length > 0 && (
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap mt={1}>
                  <Typography variant="caption" color="text.secondary" alignSelf="center">
                    Click to select:
                  </Typography>
                  {recMatches.map((m) => (
                    <Chip
                      key={m.username}
                      size="small"
                      color={recUsername === m.username ? 'primary' : 'default'}
                      label={`@${m.username} (${m.roleName})`}
                      onClick={() => setRecUsername(m.username)}
                      clickable
                    />
                  ))}
                </Stack>
              )}
            </Box>

            <Divider />

            {recError && <Alert severity="error">{recError}</Alert>}
            {recSuccess && <Alert severity="success">{recSuccess}</Alert>}

            <TextField
              size="small"
              label="Username (optional if using your personal Recovery Key)"
              placeholder="e.g. admin"
              value={recUsername}
              onChange={(e) => setRecUsername(formatUsernameInput(e.target.value))}
              fullWidth
            />
            <TextField
              size="small"
              label="Recovery Key or Emergency Code"
              placeholder="e.g. MS-A4F9-8C2D"
              value={recCode}
              onChange={(e) => setRecCode(e.target.value.toUpperCase().trim())}
              helperText="Setup Recovery Key, Profile Recovery Key, or RECOVERY-CODE.txt code"
              required
              fullWidth
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                size="small"
                label="New Password"
                type="password"
                value={recNewPassword}
                onChange={(e) => setRecNewPassword(e.target.value)}
                helperText="Minimum 6 characters"
                required
                fullWidth
              />
              <TextField
                size="small"
                label="Confirm New Password"
                type="password"
                value={recConfirmPassword}
                onChange={(e) => setRecConfirmPassword(e.target.value)}
                error={Boolean(recConfirmPassword && recConfirmPassword !== recNewPassword)}
                helperText={
                  recConfirmPassword && recConfirmPassword !== recNewPassword
                    ? 'Passwords do not match'
                    : undefined
                }
                required
                fullWidth
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setForgotOpen(false)}>Close</Button>
          <Button
            type="submit"
            form="forgot-password-form"
            variant="contained"
            disabled={recLoading}
          >
            {recLoading ? 'Resetting...' : 'Reset Password'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
