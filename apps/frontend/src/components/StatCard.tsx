import React from 'react';
import { Box, Chip, Skeleton, Stack, Typography, alpha } from '@mui/material';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { GlassCard } from './GlassCard';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  loading?: boolean;
  subtitle?: string;
  trendPercent?: number;
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  icon,
  color,
  loading = false,
  subtitle,
  trendPercent,
  onClick,
}) => (
  <GlassCard
    onClick={onClick}
    sx={{
      p: 2.25,
      height: '100%',
      cursor: onClick ? 'pointer' : 'default',
      transition: 'transform 160ms ease, border-color 160ms ease, box-shadow 160ms ease',
      '&:hover': onClick
        ? {
            transform: 'translateY(-2px)',
            borderColor: color,
          }
        : {},
    }}
  >
    {loading ? (
      <Skeleton variant="rounded" height={64} />
    ) : (
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={600} display="block" noWrap>
            {label}
          </Typography>
          <Typography variant="h5" className="tabular-nums" mt={0.5} sx={{ fontWeight: 700, fontSize: '1.35rem' }}>
            {value}
          </Typography>
          {(subtitle || typeof trendPercent === 'number') && (
            <Stack direction="row" spacing={0.75} alignItems="center" mt={0.75} flexWrap="wrap">
              {typeof trendPercent === 'number' && (
                <Chip
                  size="small"
                  icon={trendPercent >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                  label={`${trendPercent >= 0 ? '+' : ''}${trendPercent.toFixed(1)}%`}
                  color={trendPercent >= 0 ? 'success' : 'error'}
                  variant="outlined"
                  sx={{ height: 20, fontSize: '0.69rem' }}
                />
              )}
              {subtitle && (
                <Typography variant="caption" color="text.secondary" noWrap>
                  {subtitle}
                </Typography>
              )}
            </Stack>
          )}
        </Box>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: 2.5,
            bgcolor: alpha(color, 0.12),
            color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {icon}
        </Box>
      </Stack>
    )}
  </GlassCard>
);
