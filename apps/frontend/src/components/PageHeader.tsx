import React from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, badge, actions }) => (
  <Stack
    direction={{ xs: 'column', md: 'row' }}
    justifyContent="space-between"
    alignItems={{ md: 'center' }}
    flexWrap="wrap"
    useFlexGap
    gap={2}
  >
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" spacing={1.25} alignItems="center" flexWrap="wrap">
        <Typography variant="h4">{title}</Typography>
        {badge && (
          <Chip size="small" label={badge} color="primary" variant="outlined" />
        )}
      </Stack>
      {subtitle && (
        <Typography variant="body2" color="text.secondary" mt={0.35}>
          {subtitle}
        </Typography>
      )}
    </Box>
    {actions && (
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        {actions}
      </Stack>
    )}
  </Stack>
);
