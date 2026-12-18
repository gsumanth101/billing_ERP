import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, CardContent, CircularProgress, CssBaseline, Stack, ThemeProvider, Typography } from '@mui/material';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { apiClient, initApiRuntime } from './api/client';
import { buildAppTheme } from './theme/theme';
import { useAppStore } from './store/useAppStore';
import { ToastProvider } from './components/ToastProvider';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AppShell, NavKey } from './components/AppShell';
import { SetupWizardPage } from './pages/SetupWizardPage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { PosPage } from './pages/PosPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { ProductsPage } from './pages/ProductsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { InventoryPage } from './pages/InventoryPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { CustomersPage } from './pages/CustomersPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { RepairsPage } from './pages/RepairsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { AccountsPage } from './pages/AccountsPage';
import { ReportsPage } from './pages/ReportsPage';
import { UsersPage } from './pages/UsersPage';
import { SettingsPage } from './pages/SettingsPage';
import { BackupRestorePage } from './pages/BackupRestorePage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      retry: 1,
    },
  },
});

const AuthenticatedApp: React.FC = () => {
  const { token, user, logout, setSettings } = useAppStore();
  const [activePage, setActivePage] = useState<NavKey>('dashboard');
  const [recentPages, setRecentPages] = useState<NavKey[]>(['dashboard']);

  const handleNavigate = useCallback((nextPage: NavKey) => {
    setActivePage((prev) => {
      if (prev !== nextPage) {
        setRecentPages((rp) => [prev, ...rp.filter((k) => k !== prev && k !== nextPage)].slice(0, 5));
      }
      return nextPage;
    });
  }, []);

  const {
    data: setupStatus,
    isLoading: setupLoading,
    isError: setupError,
    error: setupErrObj,
    refetch: refetchSetup,
  } = useQuery({
    queryKey: ['setup-status'],
    queryFn: async () => (await apiClient.get('/setup/status')).data.data,
    retry: 5,
    retryDelay: 1000,
  });

  useQuery({
    queryKey: ['settings', token],
    queryFn: async () => {
      const res = await apiClient.get('/settings');
      setSettings(res.data.data);
      return res.data.data;
    },
    enabled: Boolean(token),
  });

  useEffect(() => {
    const onUnauth = () => logout();
    window.addEventListener('mobileshop:unauthorized', onUnauth);
    return () => window.removeEventListener('mobileshop:unauthorized', onUnauth);
  }, [logout]);

  if (setupLoading) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
        <Typography variant="body2" color="text.secondary">
          Connecting to MobileShop ERP service...
        </Typography>
      </Box>
    );
  }

  if (setupError && !setupStatus) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3 }}>
        <Card sx={{ maxWidth: 460, width: '100%' }}>
          <CardContent sx={{ p: 3.5 }}>
            <Stack spacing={2}>
              <Typography variant="h6" fontWeight={700}>
                Starting Local Business Database
              </Typography>
              <Typography variant="body2" color="text.secondary">
                The application service is still warming up or could not be reached ({(setupErrObj as any)?.message || 'Connection pending'}).
              </Typography>
              <Button variant="contained" startIcon={<RotateCcw size={16} />} onClick={() => refetchSetup()}>
                Retry Connection
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    );
  }

  if (setupStatus?.needsInitialSetup) {
    return <SetupWizardPage onCompleted={() => refetchSetup()} />;
  }

  if (!token || !user) {
    return <LoginPage shopName={setupStatus?.shopName} />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard': return <DashboardPage />;
      case 'pos': return <PosPage />;
      case 'sales': return <InvoicesPage mode="sales" />;
      case 'invoices': return <InvoicesPage mode="invoices" />;
      case 'products': return <ProductsPage />;
      case 'categories': return <CategoriesPage />;
      case 'inventory': return <InventoryPage initialTab={0} />;
      case 'imei': return <InventoryPage initialTab={1} />;
      case 'purchases': return <PurchasesPage />;
      case 'customers': return <CustomersPage />;
      case 'suppliers': return <SuppliersPage />;
      case 'repairs': return <RepairsPage />;
      case 'payments': return <PaymentsPage />;
      case 'expenses': return <ExpensesPage />;
      case 'accounts': return <AccountsPage initialTab={0} />;
      case 'cashbook': return <AccountsPage initialTab={3} />;
      case 'reports': return <ReportsPage />;
      case 'users': return <UsersPage />;
      case 'settings': return <SettingsPage />;
      case 'backups': return <BackupRestorePage />;
      default: return <DashboardPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <AppShell activePage={activePage} recentPages={recentPages} onNavigate={handleNavigate}>
      <AnimatePresence mode="wait">
        <motion.div
          key={activePage}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16 }}
        >
          {renderPage()}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
};

export const App: React.FC = () => {
  const themeMode = useAppStore((s) => s.themeMode);
  const theme = useMemo(() => buildAppTheme(themeMode), [themeMode]);
  const [runtimeReady, setRuntimeReady] = useState(false);

  useEffect(() => {
    initApiRuntime().finally(() => setRuntimeReady(true));
  }, []);

  return (
    <AppErrorBoundary>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            {runtimeReady ? (
              <AuthenticatedApp />
            ) : (
              <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CircularProgress />
              </Box>
            )}
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </AppErrorBoundary>
  );
};

export default App;
