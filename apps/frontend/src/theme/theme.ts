import { createTheme, alpha } from '@mui/material/styles';

export function buildAppTheme(mode: 'light' | 'dark') {
  const isLight = mode === 'light';

  return createTheme({
    palette: {
      mode,
      primary: {
        main: isLight ? '#4F46E5' : '#818CF8',
        dark: '#4338CA',
        light: '#A5B4FC',
      },
      secondary: {
        main: isLight ? '#0891B2' : '#22D3EE',
      },
      success: {
        main: isLight ? '#059669' : '#34D399',
      },
      warning: {
        main: isLight ? '#D97706' : '#FBBF24',
      },
      error: {
        main: isLight ? '#DC2626' : '#F87171',
      },
      background: {
        default: isLight ? '#F4F7FB' : '#090E1A',
        paper: isLight ? '#FFFFFF' : '#111827',
      },
      text: {
        primary: isLight ? '#0F172A' : '#F8FAFC',
        secondary: isLight ? '#475569' : '#94A3B8',
      },
      divider: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(248, 250, 252, 0.09)',
    },
    shape: {
      borderRadius: 12,
    },
    typography: {
      fontFamily: '"Segoe UI Variable", "Segoe UI", "Inter", system-ui, -apple-system, sans-serif',
      h4: { fontWeight: 700, letterSpacing: '-0.02em', fontSize: '1.75rem' },
      h5: { fontWeight: 700, letterSpacing: '-0.015em' },
      h6: { fontWeight: 600, letterSpacing: '-0.01em' },
      subtitle1: { fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 600, letterSpacing: '-0.005em' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundImage: isLight
              ? 'radial-gradient(at 0% 0%, rgba(79, 70, 229, 0.08) 0px, transparent 52%), radial-gradient(at 100% 0%, rgba(8, 145, 178, 0.08) 0px, transparent 52%)'
              : 'radial-gradient(at 0% 0%, rgba(79, 70, 229, 0.16) 0px, transparent 52%), radial-gradient(at 100% 0%, rgba(6, 182, 212, 0.12) 0px, transparent 52%)',
            backgroundAttachment: 'fixed',
            minHeight: '100vh',
          },
          '.tabular-nums': {
            fontVariantNumeric: 'tabular-nums',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            borderRadius: 14,
            border: `1px solid ${isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.08)'}`,
            boxShadow: isLight
              ? '0 6px 24px -6px rgba(15, 23, 42, 0.06)'
              : '0 8px 28px -6px rgba(0, 0, 0, 0.4)',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            padding: '7px 15px',
            fontSize: '0.84rem',
            lineHeight: 1.35,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition: 'all 160ms ease',
          },
          sizeSmall: {
            padding: '5px 12px',
            fontSize: '0.78rem',
            borderRadius: 8,
          },
          containedPrimary: {
            background: isLight
              ? 'linear-gradient(135deg, #4F46E5, #2563EB)'
              : 'linear-gradient(135deg, #6366F1, #3B82F6)',
            boxShadow: `0 6px 16px ${alpha('#4F46E5', 0.28)}`,
            '&:hover': {
              boxShadow: `0 8px 20px ${alpha('#4F46E5', 0.36)}`,
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 600,
            fontSize: '0.76rem',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
            color: isLight ? '#475569' : '#94A3B8',
            backgroundColor: isLight ? 'rgba(248, 250, 252, 0.92)' : 'rgba(15, 23, 42, 0.92)',
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 600,
            fontSize: '0.78rem',
            borderRadius: 8,
          },
        },
      },
    },
  });
}
