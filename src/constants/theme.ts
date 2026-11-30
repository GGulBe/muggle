import '@/global.css';

import { Platform } from 'react-native';

// 소프트 미니멀: 연회색 바탕 + 흰 카드(테두리 없이 옅은 그림자) + 잉크색 주요 버튼 + 코랄 포인트
// 코랄은 확정 결과·선택·가장 공평처럼 '눈에 띄어야 하는 곳'에만 쓴다
export const Palette = {
  bg: '#F5F6F8', // 바탕
  surface: '#FFFFFF', // 카드
  sunken: '#EEF0F3', // 입력창·꺼진 칩
  line: '#E5E8EB', // 구분선
  ink: '#191F28', // 본문·주요 버튼 (흰 글자 대비 16:1)
  secondary: '#4E5968', // 보조 글자 (7.1:1)
  muted: '#6B7684', // 메타·캡션 (흰 바탕 4.6:1)
  accent: '#FF5A3C', // 코랄: 면·아이콘·큰 글자 (흰 큰 글자 3.1:1, 잉크 글자 5.4:1)
  accentSoft: '#FFF1EC', // 선택된 칩·카드 바탕
  accentInk: '#D9381E', // 밝은 바탕 위 코랄 글자 (4.6:1)
  white: '#FFFFFF',
} as const;

const light = {
  text: Palette.ink,
  background: Palette.bg,
  backgroundElement: Palette.surface,
  backgroundSelected: Palette.sunken,
  textSecondary: Palette.secondary,
  muted: Palette.muted,
  accent: Palette.accent,
} as const;

// ponytail: 밝은 화면만 쓴다 (app.json userInterfaceStyle: light). 다크가 필요하면 여기서 분리
export const Colors = { light, dark: light } as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

// 4px 격자
export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  twoHalf: 12,
  three: 16,
  threeHalf: 20,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { chip: 999, control: 14, card: 20 } as const;

// 공통 모양: 테두리 대신 옅은 그림자, 누르면 살짝 작아진다
export const Ui = {
  card: { backgroundColor: Palette.surface, borderRadius: Radius.card, boxShadow: '0px 2px 12px rgba(25,31,40,0.06)' },
  float: { boxShadow: '0px 8px 24px rgba(25,31,40,0.12)' },
  input: { backgroundColor: Palette.sunken, borderRadius: Radius.control },
  // 칩·선택 블록: 꺼짐 = 흰 면 + 옅은 테두리 (회색 바탕·흰 카드 어디서나 보이게), 켜짐 = 연한 코랄 면 + 코랄 테두리
  off: { backgroundColor: Palette.surface, borderWidth: 1.5, borderColor: Palette.line },
  on: { backgroundColor: Palette.accentSoft, borderWidth: 1.5, borderColor: Palette.accent },
  onText: { color: Palette.accentInk, fontWeight: '700' },
  pressed: { transform: [{ scale: 0.98 }], opacity: 0.85 },
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
