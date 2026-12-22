/* eslint-disable custom/no-hardcoded-text -- Registered theme catalogue labels (UI uses zh/en helpers). */

import type { Theme, ThemeTokenSet } from './types'
import { CSS_VARS } from '../shared/platform-ui/styles/design-tokens'

function classicTokens(mode: 'light' | 'dark'): ThemeTokenSet {
  const palette = CSS_VARS[mode]
  return {
    '--color-primary': `hsl(${palette.primary})`,
    '--color-primary-hover': `hsl(${palette.primaryHover})`,
    '--color-primary-foreground': `hsl(${palette.primaryForeground})`,
    '--color-secondary': `hsl(${palette.secondary})`,
    '--color-secondary-foreground': `hsl(${palette.secondaryForeground})`,
    '--color-muted': `hsl(${palette.muted})`,
    '--color-muted-foreground': `hsl(${palette.mutedForeground})`,
    '--color-accent': `hsl(${palette.accent})`,
    '--color-accent-foreground': `hsl(${palette.accentForeground})`,
    '--color-destructive': `hsl(${palette.destructive})`,
    '--color-destructive-foreground': `hsl(${palette.destructiveForeground})`,
    '--color-background': `hsl(${palette.background})`,
    '--color-foreground': `hsl(${palette.foreground})`,
    '--color-card': `hsl(${palette.card})`,
    '--color-card-foreground': `hsl(${palette.cardForeground})`,
    '--color-popover': `hsl(${palette.popover})`,
    '--color-popover-foreground': `hsl(${palette.popoverForeground})`,
    '--color-border': `hsl(${palette.border})`,
    '--color-input': `hsl(${palette.input})`,
    '--color-ring': `hsl(${palette.ring})`,
    '--radius': CSS_VARS.light.radius,
    '--shadow-card': mode === 'light' ? '0 1px 2px 0 rgb(0 0 0 / 0.05)' : '0 2px 8px hsla(0, 0%, 0%, 0.35)',
    '--shadow-dropdown': mode === 'light'
      ? '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)'
      : '0 12px 40px hsla(0, 0%, 0%, 0.45)',
  }
}

export const classicTheme: Theme = {
  id: 'classic',
  name: '经典',
  nameEn: 'Classic',
  preview: `hsl(${CSS_VARS.light.primary})`,
  tokens: { light: classicTokens('light'), dark: classicTokens('dark') },
}
