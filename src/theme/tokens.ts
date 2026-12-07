export type ThemeMode = 'dark' | 'light';

export interface ThemePalette {
  bgCanvas: string;
  bgCard: string;
  bgElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  emerald: string;
  emeraldSoft: string;
  amber: string;
  amberSoft: string;
  rose: string;
  roseSoft: string;
  cobalt: string;
  cobaltSoft: string;
}

export const DARK_PALETTE: ThemePalette = {
  bgCanvas: '#0B0F17',
  bgCard: '#131A26',
  bgElevated: '#1A2333',
  border: '#243044',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  emerald: '#10B981',
  emeraldSoft: 'rgba(16, 185, 129, 0.14)',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.14)',
  rose: '#EF4444',
  roseSoft: 'rgba(239, 68, 68, 0.14)',
  cobalt: '#3B82F6',
  cobaltSoft: 'rgba(59, 130, 246, 0.14)',
};

export const LIGHT_PALETTE: ThemePalette = {
  bgCanvas: '#F8FAFC',
  bgCard: '#FFFFFF',
  bgElevated: '#F1F5F9',
  border: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  emerald: '#059669',
  emeraldSoft: 'rgba(5, 150, 105, 0.12)',
  amber: '#D97706',
  amberSoft: 'rgba(217, 119, 6, 0.12)',
  rose: '#DC2626',
  roseSoft: 'rgba(220, 38, 38, 0.12)',
  cobalt: '#2563EB',
  cobaltSoft: 'rgba(37, 99, 235, 0.12)',
};

export function getPalette(mode: ThemeMode): ThemePalette {
  return mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;
