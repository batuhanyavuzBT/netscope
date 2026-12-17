import type { Severity } from '../types';

/**
 * Tasarım belirteçleri — sade terminal dili.
 *
 * Siyah zemin, tek vurgu rengi (fosfor yeşili), eş aralıklı yazı ve keskin
 * köşeler. Gölge, degrade, parlama efekti yok: tema süsle değil, tipografi
 * ve ince çizgilerle kurulur.
 */
export const colors = {
  background: '#090B0A',
  surface: '#0E1210',
  surfaceRaised: '#171D19',
  border: '#25322A',
  text: '#D5E0D7',
  textMuted: '#7F8F83',
  textFaint: '#4C5A50',
  accent: '#4AF28B', // fosfor yeşili
  accentMuted: 'rgba(74, 242, 139, 0.10)',
  onAccent: '#041008',
  signal: '#4AF28B',
  danger: '#FF5C5C',
  warning: '#FFB547',
  caution: '#5CB8FF',
  success: '#4AF28B',
} as const;

export const severityColors: Record<Severity, string> = {
  high: colors.danger,
  medium: colors.warning,
  low: colors.caution,
  info: colors.textMuted,
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Köşeler bilinçli olarak keskindir. */
export const radius = { sm: 0, md: 0, lg: 0, pill: 0 } as const;

export const fonts = {
  display: 'IBMPlexMono_600SemiBold',
  sans: 'IBMPlexSans_400Regular',
  sansStrong: 'IBMPlexSans_600SemiBold',
  mono: 'IBMPlexMono_400Regular',
  monoStrong: 'IBMPlexMono_600SemiBold',
} as const;

export const type = {
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, color: colors.text },
  /** Büyük rakamlar (puan, sayaç). */
  numeral: { fontFamily: fonts.display, color: colors.text, fontVariant: ['tabular-nums'] },
  /** Büyük harfli küçük etiket: bölüm başlıkları, alan adları. */
  heading: { fontFamily: fonts.monoStrong, fontSize: 11, color: colors.text, letterSpacing: 1.4 },
  label: { fontFamily: fonts.mono, fontSize: 11, color: colors.textMuted, letterSpacing: 1 },
  body: { fontFamily: fonts.sans, fontSize: 15, color: colors.text, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.sansStrong, fontSize: 15, color: colors.text, lineHeight: 21 },
  caption: { fontFamily: fonts.sans, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  mono: { fontFamily: fonts.mono, fontSize: 14, color: colors.text },
} as const;
