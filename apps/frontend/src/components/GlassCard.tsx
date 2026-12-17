import React from 'react';
import { Paper, PaperProps, useTheme } from '@mui/material';

export const GlassCard: React.FC<PaperProps> = ({ sx, children, ...rest }) => {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';

  return (
    <Paper
      elevation={0}
      sx={{
        backgroundColor: isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(17, 24, 39, 0.86)',
        backdropFilter: 'blur(12px)',
        border: `1px solid ${isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)'}`,
        boxShadow: isLight
          ? '0 8px 28px -8px rgba(15, 23, 42, 0.07)'
          : '0 8px 28px -8px rgba(0, 0, 0, 0.42)',
        borderRadius: 3,
        overflow: 'hidden',
        transition: 'box-shadow 180ms ease, border-color 180ms ease',
        ...sx,
      }}
      {...rest}
    >
      {children}
    </Paper>
  );
};
