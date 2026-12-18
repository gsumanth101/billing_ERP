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
        default: isLight ? '#F8FAFC' : '#090D16',
        paper: isLight ? '#FFFFFF' : '#101624',
      },
      text: {
        primary: isLight ? '#0F172A' : '#F1F5F9',
        secondary: isLight ? '#475569' : '#94A3B8',
      },
      divider: isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(248, 250, 252, 0.09)',
    },
    shape: {
      borderRadius: 10,
    },
    typography: {
      fontFamily: '"Segoe UI Variable", "Segoe UI", "Inter", system-ui, -apple-system, sans-serif',
      h4: { fontWeight: 700, letterSpacing: '-0.025em', fontSize: '1.65rem', lineHeight: 1.25 },
      h5: { fontWeight: 700, letterSpacing: '-0.015em', fontSize: '1.3rem' },
      h6: { fontWeight: 600, letterSpacing: '-0.01em', fontSize: '1.04rem' },
      subtitle1: { fontWeight: 600, fontSize: '0.94rem' },
      subtitle2: { fontWeight: 600, fontSize: '0.84rem' },
      body2: { fontSize: '0.84rem' },
      button: { textTransform: 'none', fontWeight: 600, letterSpacing: '-0.005em' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundImage: isLight
              ? 'radial-gradient(at 0% 0%, rgba(79, 70, 229, 0.05) 0px, transparent 48%), radial-gradient(at 100% 0%, rgba(8, 145, 178, 0.05) 0px, transparent 48%)'
              : 'radial-gradient(at 0% 0%, rgba(79, 70, 229, 0.14) 0px, transparent 48%), radial-gradient(at 100% 0%, rgba(6, 182, 212, 0.09) 0px, transparent 48%)',
            backgroundAttachment: 'fixed',
            minHeight: '100vh',
            overflowX: 'hidden',
          },
          '.tabular-nums': {
            fontVariantNumeric: 'tabular-nums',
          },
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::before, *::after': {
              animationDuration: '0.01ms !important',
              transitionDuration: '0.01ms !important',
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            borderRadius: 12,
            border: `1px solid ${isLight ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.08)'}`,
            boxShadow: isLight
              ? '0 1px 3px rgba(15, 23, 42, 0.04), 0 8px 24px -8px rgba(15, 23, 42, 0.05)'
              : '0 8px 28px -8px rgba(0, 0, 0, 0.48)',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            padding: '7px 14px',
            fontSize: '0.83rem',
            lineHeight: 1.35,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition: 'all 140ms ease',
          },
          sizeSmall: {
            padding: '5px 11px',
            fontSize: '0.78rem',
            borderRadius: 7,
          },
          containedPrimary: {
            background: isLight
              ? 'linear-gradient(135deg, #4F46E5, #4338CA)'
              : 'linear-gradient(135deg, #6366F1, #4F46E5)',
            boxShadow: `0 2px 10px ${alpha('#4F46E5', 0.25)}`,
            '&:hover': {
              boxShadow: `0 4px 14px ${alpha('#4F46E5', 0.35)}`,
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: {
            fontWeight: 600,
            fontSize: '0.74rem',
            textTransform: 'uppercase',
            letterSpacing: '0.045em',
            color: isLight ? '#475569' : '#94A3B8',
            backgroundColor: isLight ? '#F8FAFC' : '#131B2E',
            borderBottom: `1px solid ${isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.09)'}`,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 600,
            fontSize: '0.76rem',
            borderRadius: 7,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 14,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
            minHeight: 40,
          },
        },
      },
    },
  });
}
