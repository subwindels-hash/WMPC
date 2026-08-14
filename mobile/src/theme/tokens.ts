/**
 * WMPC Mobile design tokens — aligned with frontend/tailwind.config.ts
 * so the app feels like the same WMPC platform users see on web.
 */

export const colors = {
  primary: {
    50: '#f0f5ff',
    100: '#e0eaff',
    200: '#c7d7fe',
    300: '#a4bcfd',
    400: '#818cf8',
    500: '#6366f1',
    600: '#4f46e5',
    700: '#4338ca',
    800: '#3730a3',
    900: '#312e81',
    950: '#1e1b4b',
  },
  accent: {
    50: '#fff7ed',
    100: '#ffedd5',
    400: '#fb923c',
    500: '#f97316',
    600: '#ea580c',
  },
  success: '#16a34a',
  warning: '#d97706',
  danger: '#dc2626',
  live: '#ef4444',
  background: '#f8fafc',
  surface: '#ffffff',
  border: '#e2e8f0',
  text: {
    primary: '#0f172a',
    secondary: '#64748b',
    muted: '#94a3b8',
    inverse: '#ffffff',
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;

export const typography = {
  hero: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  title: { fontSize: 18, fontWeight: '700' as const, lineHeight: 24 },
  subtitle: { fontSize: 16, fontWeight: '600' as const, lineHeight: 22 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '400' as const, lineHeight: 16 },
  label: { fontSize: 11, fontWeight: '600' as const, lineHeight: 14, letterSpacing: 0.3 },
} as const;

export const shadows = {
  card: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  bar: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
} as const;

/** Brand constants shared with web frontend/src/lib/constants.ts */
export const APP_NAME = 'WINDELS';
export const APP_FULL_NAME = 'WINDELS MarketPlace Community';
export const APP_SHORT = 'WMPC';
