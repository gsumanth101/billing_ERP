import React from 'react';
import { Box, CircularProgress, Skeleton, Stack, Typography } from '@mui/material';
import { motion } from 'framer-motion';

export const PageLoader: React.FC<{ label?: string }> = ({ label = 'Loading data...' }) => (
  <Box
    component={motion.div}
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    sx={{
      py: 8,
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    }}
  >
    <Box sx={{ position: 'relative', display: 'inline-flex' }}>
      <CircularProgress size={42} thickness={4} />
    </Box>
    <Typography variant="body2" color="text.secondary" fontWeight={500}>
      {label}
    </Typography>
  </Box>
);

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
  <Stack spacing={1.25} p={2.5}>
    <Skeleton variant="rounded" height={36} />
    {Array.from({ length: rows }).map((_, i) => (
      <Skeleton key={i} variant="rounded" height={42} animation="wave" />
    ))}
  </Stack>
);
