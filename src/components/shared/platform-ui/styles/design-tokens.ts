/**
 * GeniSpace Design Tokens
 *
 * Single source of truth for all design values across the platform.
 * Aligned with DESIGN_GUIDELINE.html v2.0 and GeniSpace_Design_Guideline.md v1.1.0.
 */

// ---------------------------------------------------------------------------
// CSS Variable Tokens (HSL values without "hsl()" wrapper, consumed via CSS vars)
// ---------------------------------------------------------------------------

export const CSS_VARS = {
  light: {
    background: '225 33.33% 97.65%',
    foreground: '222.22 29.67% 17.84%',
    card: '0 0.00% 100.00%',
    cardForeground: '222.22 29.67% 17.84%',
    popover: '0 0.00% 100.00%',
    popoverForeground: '222.22 29.67% 17.84%',
    primary: '236.96 64.49% 58.04%',
    primaryHover: '236.19 49.61% 50.20%',
    primaryForeground: '0 0.00% 100.00%',
    secondary: '222.86 30.43% 95.49%',
    secondaryForeground: '217.71 19.77% 34.71%',
    muted: '217.50 40.00% 96.08%',
    mutedForeground: '217.06 15.04% 44.31%',
    accent: '236.25 100.00% 96.86%',
    accentForeground: '236.19 49.61% 50.20%',
    destructive: '351.84 61.51% 46.86%',
    destructiveForeground: '0 0% 100%',
    border: '220 27.27% 91.37%',
    input: '219 25.00% 84.31%',
    ring: '236.96 64.49% 58.04%',
    radius: '0.625rem',
    // Sidebar
    sidebarBackground: '225 40.00% 98.04%',
    sidebarForeground: '217.71 19.77% 34.71%',
    sidebarPrimary: '236.19 49.61% 50.20%',
    sidebarPrimaryForeground: '0 0.00% 100.00%',
    sidebarAccent: '236.25 100.00% 96.86%',
    sidebarAccentForeground: '236.19 49.61% 50.20%',
    sidebarBorder: '220 27.27% 91.37%',
    sidebarRing: '236.96 64.49% 58.04%',
  },
  dark: {
    background: '226.15 28.89% 8.82%',
    foreground: '224 48.39% 93.92%',
    card: '224.21 27.54% 13.53%',
    cardForeground: '224 48.39% 93.92%',
    popover: '223.64 25.58% 16.86%',
    popoverForeground: '224 48.39% 93.92%',
    primary: '235.56 100.00% 84.12%',
    primaryHover: '235.16 100.00% 87.84%',
    primaryForeground: '232.50 43.24% 14.51%',
    secondary: '224.35 23.23% 19.41%',
    secondaryForeground: '222.50 37.50% 87.45%',
    muted: '221.74 24.73% 18.24%',
    mutedForeground: '221.14 25.93% 73.53%',
    accent: '232.86 32.31% 25.49%',
    accentForeground: '235.79 100.00% 88.82%',
    destructive: '349.79 59.00% 46.86%',
    destructiveForeground: '0 0% 100%',
    border: '221.38 23.20% 24.51%',
    input: '221.82 18.44% 35.10%',
    ring: '235.56 100.00% 84.12%',
    // Sidebar
    sidebarBackground: '225 28.57% 10.98%',
    sidebarForeground: '222.50 37.50% 87.45%',
    sidebarPrimary: '235.79 100.00% 88.82%',
    sidebarPrimaryForeground: '232.50 43.24% 14.51%',
    sidebarAccent: '232.86 32.31% 25.49%',
    sidebarAccentForeground: '235.79 100.00% 88.82%',
    sidebarBorder: '221.38 23.20% 24.51%',
    sidebarRing: '235.56 100.00% 84.12%',
  },
} as const;

// ---------------------------------------------------------------------------
// Brand Colors (static hex values, used in Tailwind config extend)
// ---------------------------------------------------------------------------

export const BRAND_COLORS = {
  ink: {
    black: '#171717',   // neutral-900, primary text
    dark: '#262626',    // neutral-800, secondary text
    medium: '#404040',  // neutral-700, body text
    light: '#737373',   // neutral-500, muted text
  },
  brand: {
    primary: '#4f56d9',
    'primary-light': '#5259d2',
    'primary-dark': '#343ba5',
  },
  paper: {
    light: '#FFFCF7',
    medium: '#FDF7EF',
    dark: '#FBF1E4',
  },
  surface: {
    DEFAULT: '#ffffff',
    dark: '#10131d',
    darker: '#191e2c',
    light: '#f7f8fb',
  },
  content: {
    DEFAULT: '#111827',
    dark: '#fafafa',
    muted: '#4b5563',
    'dark-muted': '#d1d5db',
  },
  accent: {
    DEFAULT: '#4f56d9',
    light: '#969eff',
    dark: '#4149bf',
    foreground: '#ffffff',
  },
  functional: {
    success: '#087653',
    warning: '#94500a',
    error: '#c12e42',
    info: '#4149bf',
  },
} as const;

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------

export const TYPOGRAPHY = {
  fontFamily: {
    sans: [
      'Inter',
      'Noto Sans SC',
      'system-ui',
      '-apple-system',
      'BlinkMacSystemFont',
      'Segoe UI',
      'PingFang SC',
      'Microsoft YaHei',
      'Helvetica Neue',
      'Arial',
      'sans-serif',
    ],
    mono: [
      'Geist Mono',
      'Noto Sans SC',
      'Consolas',
      'Monaco',
      'Courier New',
      'monospace',
    ],
    display: [
      'Space Grotesk',
      'Noto Sans SC',
      'system-ui',
      '-apple-system',
      'BlinkMacSystemFont',
      'sans-serif',
    ],
  },
  fontSize: {
    xs: '0.75rem',     // 10.5px  (at 14px root)
    sm: '0.875rem',    // 12.25px
    base: '1rem',      // 14px
    lg: '1.125rem',    // 15.75px
    xl: '1.25rem',     // 17.5px
    '2xl': '1.5rem',   // 21px
    '3xl': '1.75rem',  // 24.5px
    '4xl': '2rem',     // 28px
  },
  lineHeight: {
    tight: '1.1',
    normal: '1.3',
    relaxed: '1.5',
  },
} as const;

// ---------------------------------------------------------------------------
// Spacing (4px base grid)
// ---------------------------------------------------------------------------

export const SPACING = {
  px: '1px',
  0: '0',
  0.5: '2px',
  1: '4px',
  1.5: '6px',
  2: '8px',
  2.5: '10px',
  3: '12px',
  3.5: '14px',
  4: '16px',
  5: '20px',
  6: '24px',
  7: '28px',
  8: '32px',
  9: '36px',
  10: '40px',
  12: '48px',
  16: '64px',
  20: '80px',
  24: '96px',
} as const;

// ---------------------------------------------------------------------------
// Shadows
// ---------------------------------------------------------------------------

export const SHADOWS = {
  sm: '0 2px 4px rgba(10, 10, 10, 0.08)',
  md: '0 4px 12px rgba(10, 10, 10, 0.12)',
  lg: '0 8px 24px rgba(10, 10, 10, 0.16)',
} as const;

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------

export const TRANSITIONS = {
  fast: '150ms',
  standard: '300ms',
  slow: '500ms',
} as const;

// ---------------------------------------------------------------------------
// Modal Dimensions
// ---------------------------------------------------------------------------

export const MODAL_DIMENSIONS = {
  sm: { width: '480px', maxHeight: '90vh' },
  md: { width: '640px', maxHeight: '90vh' },
  lg: { width: '896px', maxHeight: '90vh' },
  xl: { width: '1000px', maxHeight: '90vh' },

  wide: { width: 'min(1152px, 95vw)', maxHeight: '90vh' },
  full: { width: '95vw', maxHeight: '95vh' },
} as const;
