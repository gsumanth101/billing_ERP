import React from 'react';
import { Box, Divider, Drawer, IconButton, Stack, Typography } from '@mui/material';
import { X } from 'lucide-react';

interface RecordDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  width?: number;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const RecordDrawer: React.FC<RecordDrawerProps> = ({
  open,
  onClose,
  title,
  subtitle,
  width = 480,
  actions,
  children,
}) => (
  <Drawer
    anchor="right"
    open={open}
    onClose={onClose}
    PaperProps={{
      sx: {
        width: { xs: '100%', sm: width },
        borderRadius: { sm: '14px 0 0 14px' },
        p: 0,
        display: 'flex',
        flexDirection: 'column',
      },
    }}
  >
    <Box sx={{ px: 3, py: 2.25, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h6" fontWeight={700} noWrap>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="caption" color="text.secondary" display="block">
            {subtitle}
          </Typography>
        )}
      </Box>
      <IconButton size="small" onClick={onClose} aria-label="Close details">
        <X size={18} />
      </IconButton>
    </Box>
    <Divider />
    <Box sx={{ flex: 1, overflowY: 'auto', p: 3 }}>{children}</Box>
    {actions && (
      <>
        <Divider />
        <Stack direction="row" spacing={1.25} justifyContent="flex-end" sx={{ px: 3, py: 2 }}>
          {actions}
        </Stack>
      </>
    )}
  </Drawer>
);
