import React from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { RefreshCw, SearchX } from 'lucide-react';
import { Illustration, IllustrationKey } from './Illustration';

export type EmptyReason = 'no-records' | 'no-search' | 'no-date-range' | 'error';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  illustration?: IllustrationKey;
  reason?: EmptyReason;
  compact?: boolean;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondaryAction,
  illustration,
  reason = 'no-records',
  compact = false,
}) => {
  const resolvedIllustration: IllustrationKey =
    illustration || (reason === 'error' ? 'error' : 'empty');

  return (
    <Box
      sx={{
        py: compact ? 3.5 : 6,
        px: 3,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 1.25,
      }}
    >
      {reason === 'no-search' && !illustration ? (
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            bgcolor: 'action.hover',
            color: 'primary.main',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mb: 0.5,
          }}
        >
          <SearchX size={26} />
        </Box>
      ) : (
        <Illustration
          name={resolvedIllustration}
          maxWidth={compact ? 150 : 210}
          height={compact ? 105 : 145}
        />
      )}

      <Typography variant={compact ? 'subtitle1' : 'h6'} fontWeight={700} mt={0.5}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" maxWidth={440}>
        {description}
      </Typography>

      {(actionLabel || secondaryLabel) && (
        <Stack direction="row" spacing={1.25} mt={1} flexWrap="wrap" justifyContent="center">
          {secondaryLabel && onSecondaryAction && (
            <Button variant="outlined" size={compact ? 'small' : 'medium'} onClick={onSecondaryAction}>
              {secondaryLabel}
            </Button>
          )}
          {actionLabel && onAction && (
            <Button
              variant="contained"
              color={reason === 'error' ? 'warning' : 'primary'}
              size={compact ? 'small' : 'medium'}
              startIcon={reason === 'error' ? <RefreshCw size={15} /> : undefined}
              onClick={onAction}
            >
              {actionLabel}
            </Button>
          )}
        </Stack>
      )}
    </Box>
  );
};
