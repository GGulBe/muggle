import { StyleSheet, Text, View } from 'react-native';

import { Palette, Radius } from '@/constants/theme';
import { STATUS_LABEL, type Party } from '@/lib/party';

// 파티 단계 표시: 입력 = 회색, 투표 = 연한 코랄, 확정 = 잉크
const LOOK = {
  gathering: { bg: Palette.sunken, fg: Palette.secondary },
  voting: { bg: Palette.accentSoft, fg: Palette.accentInk },
  closed: { bg: Palette.ink, fg: Palette.white },
} as const;

export function StatusPill({ status }: { status: Party['status'] }) {
  const look = LOOK[status];
  return (
    <View style={[styles.pill, { backgroundColor: look.bg }]}>
      <Text style={[styles.text, { color: look.fg }]}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: Radius.chip, paddingHorizontal: 10, paddingVertical: 4 },
  text: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
});
