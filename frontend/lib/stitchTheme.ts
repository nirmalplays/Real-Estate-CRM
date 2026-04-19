/**
 * Design tokens — sage / forest palette (softer than pure black & white)
 *
 * Font keys must match names passed to useFonts() in app/_layout.tsx
 */
import { TextStyle } from 'react-native';

export const stitchFonts = {
  manropeRegular: 'Manrope_400Regular',
  manropeSemiBold: 'Manrope_600SemiBold',
  manropeBold: 'Manrope_700Bold',
  manropeExtraBold: 'Manrope_800ExtraBold',
  interRegular: 'Inter_400Regular',
  interMedium: 'Inter_500Medium',
  interSemiBold: 'Inter_600SemiBold',
  interBold: 'Inter_700Bold',
} as const;

export const stitchColors = {
  surface: '#ecf4ef',
  surfaceContainerLow: '#e2ede6',
  surfaceContainer: '#d8e5dc',
  surfaceContainerHigh: '#cdddcf',
  surfaceContainerHighest: '#c3d6c4',
  surfaceDim: '#b8cab9',
  surfaceBright: '#f4faf6',
  surfaceLowest: '#fafcf9',
  onSurface: '#1a3328',
  onSurfaceVariant: '#4a6256',
  /** Primary actions, active nav — forest green (not black) */
  primary: '#2d6a4f',
  onPrimary: '#f8fcfa',
  primaryContainer: '#1b4332',
  onPrimaryContainer: '#b7e4c7',
  primaryFixed: '#d8f3dc',
  onPrimaryFixed: '#1b4332',
  secondary: '#52796f',
  secondaryContainer: '#cfe3dc',
  onSecondaryContainer: '#3d5c54',
  outline: '#6b8879',
  outlineVariant: '#aec3b6',
  error: '#c53030',
  errorContainer: '#fed7d7',
  onError: '#ffffff',
  tertiaryMuted: '#5c6b63',
  /** Left rail / strong header backgrounds */
  navRail: '#1b4332',
  navRailMuted: 'rgba(216, 243, 220, 0.55)',
  navRailActive: 'rgba(255, 255, 255, 0.12)',
} as const;

export const stitchRadii = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

export const stitchShadowAmbient = {
  shadowColor: '#1b4332',
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 8 },
  elevation: 4,
};

export const stitchShadowTab = {
  shadowColor: '#1b4332',
  shadowOpacity: 0.06,
  shadowRadius: 20,
  shadowOffset: { width: 0, height: -2 },
  elevation: 8,
};

export function headlineLg(color: string = stitchColors.primary): TextStyle {
  return {
    fontFamily: stitchFonts.manropeExtraBold,
    fontSize: 28,
    letterSpacing: -0.56,
    color,
  };
}

export function headlineMd(color: string = stitchColors.onSurface): TextStyle {
  return {
    fontFamily: stitchFonts.manropeBold,
    fontSize: 22,
    letterSpacing: -0.44,
    color,
  };
}

export function bodyMd(color: string = stitchColors.onSurface): TextStyle {
  return {
    fontFamily: stitchFonts.interRegular,
    fontSize: 15,
    lineHeight: 24,
    color,
  };
}

export function labelCaps(color: string = stitchColors.secondary): TextStyle {
  return {
    fontFamily: stitchFonts.interBold,
    fontSize: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color,
  };
}
