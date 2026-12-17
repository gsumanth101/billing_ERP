import React from 'react';
import { Box, Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected display error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary]', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 3,
          bgcolor: '#f8fafc',
        }}
      >
        <Card sx={{ maxWidth: 520, width: '100%' }}>
          <CardContent sx={{ p: 4 }}>
            <Stack spacing={2.5} alignItems="flex-start">
              <Stack direction="row" spacing={1.5} alignItems="center">
                <AlertTriangle size={28} color="#d97706" />
                <Typography variant="h6" fontWeight={700}>
                  Screen Recovery Required
                </Typography>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                MobileShop ERP encountered an unexpected issue while displaying this screen. Your saved business records are safe in the database.
              </Typography>
              <Box
                sx={{
                  p: 1.5,
                  width: '100%',
                  borderRadius: 1.5,
                  bgcolor: 'rgba(15,23,42,0.05)',
                  fontFamily: 'monospace',
                  fontSize: '0.78rem',
                  wordBreak: 'break-word',
                }}
              >
                {this.state.errorMessage}
              </Box>
              <Stack direction="row" spacing={1.5}>
                <Button
                  variant="contained"
                  startIcon={<RotateCcw size={16} />}
                  onClick={() => window.location.reload()}
                >
                  Reload Application
                </Button>
                <Button
                  variant="outlined"
                  onClick={() => {
                    this.setState({ hasError: false, errorMessage: '' });
                  }}
                >
                  Try Recovering Screen
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    );
  }
}
