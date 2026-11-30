import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, Palette, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return <Text style={[{ color: theme[themeColor ?? 'text'] }, styles[type], themeColor && { color: theme[themeColor] }, style]} {...rest} />;
}

const styles = StyleSheet.create({
  // 제목은 굵고 자간을 살짝 좁혀서 또렷하게
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 400,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
    letterSpacing: -0.2,
  },
  title: {
    fontSize: 34,
    fontWeight: 800,
    lineHeight: 42,
    letterSpacing: -0.8,
    color: Palette.ink,
  },
  subtitle: {
    fontSize: 26,
    lineHeight: 34,
    fontWeight: 700,
    letterSpacing: -0.6,
    color: Palette.ink,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    color: Palette.accentInk,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
