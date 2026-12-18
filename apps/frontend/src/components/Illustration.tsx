import React, { useState } from 'react';
import { Box, SxProps, Theme, useTheme } from '@mui/material';
import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

import dashboardSvg from '../assets/illustrations/dashboard.svg';
import posSvg from '../assets/illustrations/pos.svg';
import productsSvg from '../assets/illustrations/products.svg';
import inventorySvg from '../assets/illustrations/inventory.svg';
import customersSvg from '../assets/illustrations/customers.svg';
import suppliersSvg from '../assets/illustrations/suppliers.svg';
import purchasesSvg from '../assets/illustrations/purchases.svg';
import servicingSvg from '../assets/illustrations/servicing.svg';
import paymentsSvg from '../assets/illustrations/payments.svg';
import accountsSvg from '../assets/illustrations/accounts.svg';
import reportsSvg from '../assets/illustrations/reports.svg';
import employeesSvg from '../assets/illustrations/employees.svg';
import settingsSvg from '../assets/illustrations/settings.svg';
import backupSvg from '../assets/illustrations/backup.svg';
import welcomeSvg from '../assets/illustrations/welcome.svg';
import emptySvg from '../assets/illustrations/empty.svg';
import errorSvg from '../assets/illustrations/error.svg';
import invoiceSvg from '../assets/illustrations/invoice.svg';

export type IllustrationKey =
  | 'dashboard'
  | 'pos'
  | 'products'
  | 'inventory'
  | 'customers'
  | 'suppliers'
  | 'purchases'
  | 'servicing'
  | 'payments'
  | 'accounts'
  | 'reports'
  | 'employees'
  | 'settings'
  | 'backup'
  | 'welcome'
  | 'empty'
  | 'error'
  | 'invoice';

const ILLUSTRATION_MAP: Record<IllustrationKey, { src: string; alt: string }> = {
  dashboard: { src: dashboardSvg, alt: 'Business analytics dashboard illustration' },
  pos: { src: posSvg, alt: 'Retail point of sale billing illustration' },
  products: { src: productsSvg, alt: 'Mobile devices and product catalog illustration' },
  inventory: { src: inventorySvg, alt: 'Warehouse and stock management illustration' },
  customers: { src: customersSvg, alt: 'Customer directory and insights illustration' },
  suppliers: { src: suppliersSvg, alt: 'Supplier partnership illustration' },
  purchases: { src: purchasesSvg, alt: 'Purchase order and stock intake illustration' },
  servicing: { src: servicingSvg, alt: 'Mobile repair and servicing workflow illustration' },
  payments: { src: paymentsSvg, alt: 'Payments and cash register illustration' },
  accounts: { src: accountsSvg, alt: 'Financial ledger and accounting illustration' },
  reports: { src: reportsSvg, alt: 'Data analytics and business reports illustration' },
  employees: { src: employeesSvg, alt: 'Employees and permissions collaboration illustration' },
  settings: { src: settingsSvg, alt: 'Store configuration and preferences illustration' },
  backup: { src: backupSvg, alt: 'Backup and data protection illustration' },
  welcome: { src: welcomeSvg, alt: 'Welcome onboarding illustration' },
  empty: { src: emptySvg, alt: 'Empty records state illustration' },
  error: { src: errorSvg, alt: 'Error or connection warning illustration' },
  invoice: { src: invoiceSvg, alt: 'Digital tax invoice illustration' },
};

interface IllustrationProps {
  name: IllustrationKey;
  maxWidth?: number;
  height?: number;
  animate?: boolean;
  sx?: SxProps<Theme>;
}

export const Illustration: React.FC<IllustrationProps> = ({
  name,
  maxWidth = 220,
  height = 150,
  animate = true,
  sx,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [failed, setFailed] = useState(false);
  const meta = ILLUSTRATION_MAP[name] || ILLUSTRATION_MAP.empty;

  if (failed) {
    return (
      <Box
        aria-label={meta.alt}
        sx={{
          width: 72,
          height: 72,
          borderRadius: '50%',
          bgcolor: 'action.hover',
          color: 'primary.main',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...sx,
        }}
      >
        <Sparkles size={30} />
      </Box>
    );
  }

  return (
    <Box
      component={animate ? motion.div : 'div'}
      {...(animate
        ? {
            initial: { opacity: 0, scale: 0.96 },
            animate: { opacity: 1, scale: 1 },
            transition: { duration: 0.25 },
          }
        : {})}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 1,
        borderRadius: 3,
        bgcolor: isDark ? 'rgba(255,255,255,0.03)' : 'transparent',
        maxWidth,
        width: '100%',
        ...sx,
      }}
    >
      <Box
        component="img"
        src={meta.src}
        alt={meta.alt}
        loading="lazy"
        onError={() => setFailed(true)}
        sx={{
          width: '100%',
          maxHeight: height,
          objectFit: 'contain',
          display: 'block',
          filter: isDark ? 'brightness(0.95) contrast(1.04)' : 'none',
        }}
      />
    </Box>
  );
};
