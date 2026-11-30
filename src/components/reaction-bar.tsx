import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SmilePlus } from 'lucide-react-native';
import Animated, { FadeIn, FadeInUp, FadeOut, LinearTransition } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Palette, Radius, Ui } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { firstEmoji, type Reaction } from '@/lib/party';

// 바로 고를 수 있는 이모지. 여기 없는 건 '키보드로 다른 이모지'에서
const EMOJIS = [
  '👍', '❤️', '😋', '🤤', '😍', '🥰', '😆', '🤣', '😂', '😊', '🙂', '😮',
  '🤔', '😐', '😅', '😢', '😭', '😱', '🥺', '😴', '🙄', '😤', '🤢', '👎',
  '👏', '🙌', '🙏', '👌', '✌️', '💪', '🔥', '✨', '💯', '⭐', '🎉', '💸',
  '🍖', '🥩', '🍗', '🍕', '🍔', '🍜', '🍣', '🍱', '🍚', '🥘', '🌮', '🍝',
  '☕', '🍰', '🍦', '🍺', '🍻', '🍷', '🥂', '🍶', '🚇', '🚗', '🏃', '⏰',
];

type Props = {
  reactions: Reaction[]; // 이 후보에 달린 반응
  me: string | null;
  onToggle: (emoji: string) => void;
};

// 채팅처럼 아무 이모지나 남기는 반응 바. 같은 이모지를 누르면 +1, 다시 누르면 취소
export function ReactionBar({ reactions, me, onToggle }: Props) {
  const theme = useTheme();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // 처음 달린 순서대로 묶어서 센다
  const groups = new Map<string, { n: number; mine: boolean }>();
  for (const r of reactions) {
    const g = groups.get(r.emoji) ?? { n: 0, mine: false };
    groups.set(r.emoji, { n: g.n + 1, mine: g.mine || r.user_id === me });
  }

  const submit = (text: string) => {
    setDraft(text);
    const e = firstEmoji(text.replace(/[\p{L}\p{N}\p{P}\s]/gu, '')); // 글자는 건너뛰고 이모지만
    if (!e) return;
    close();
    if (!groups.get(e)?.mine) onToggle(e);
  };

  const [typing, setTyping] = useState(false);
  const close = () => {
    setAdding(false);
    setTyping(false);
    setDraft('');
  };
  const pick = (e: string) => {
    close();
    if (!groups.get(e)?.mine) onToggle(e);
  };

  const chip = (on: boolean) => [
    styles.chip,
    on ? Ui.on : Ui.off,
  ];

  return (
    <Animated.View layout={LinearTransition} style={styles.row}>
      {[...groups].map(([emoji, g]) => (
        <Animated.View key={emoji} entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} layout={LinearTransition}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${emoji} 반응 ${g.n}개${g.mine ? ', 내가 누름' : ''}`}
            onPress={() => onToggle(emoji)}
            style={({ pressed }) => [...chip(g.mine), pressed && styles.pressed]}>
            <ThemedText type="small">{emoji}</ThemedText>
            {/* 숫자가 바뀔 때마다 살짝 튀어 오르게 key로 다시 마운트 */}
            <Animated.View key={g.n} entering={FadeInUp.duration(160)}>
              <ThemedText type="small" style={g.mine && styles.mineCount}>{g.n}</ThemedText>
            </Animated.View>
          </Pressable>
        </Animated.View>
      ))}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="이모지 반응 추가"
        onPress={() => setAdding(true)}
        style={({ pressed }) => [...chip(false), pressed && styles.pressed]}>
        <SmilePlus size={18} strokeWidth={2} color={Palette.secondary} />
      </Pressable>

      {/* 채팅 앱처럼 아래에서 바로 이모지 패널이 올라오고, 누르면 바로 반응 */}
      <Modal visible={adding} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="닫기" />
        <View style={[styles.sheet, typing && styles.sheetTop]}>
          {typing ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">키보드의 이모지 버튼을 눌러 아무거나 골라 주세요</ThemedText>
              <TextInput
                ref={input}
                autoFocus
                value={draft}
                onChangeText={submit}
                placeholder="이모지"
                placeholderTextColor={theme.muted}
                accessibilityLabel="반응할 이모지 입력"
                style={[styles.input, { color: theme.text }]}
              />
            </>
          ) : (
            <>
              <ScrollView contentContainerStyle={styles.grid}>
                {EMOJIS.map((e) => (
                  <Pressable key={e} accessibilityRole="button" accessibilityLabel={`${e} 반응`} onPress={() => pick(e)}
                    style={({ pressed }) => [styles.cell, pressed && styles.cellPressed]}>
                    <ThemedText style={styles.emoji}>{e}</ThemedText>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={styles.more}>
                <ThemedText type="small" themeColor="textSecondary">키보드로 다른 이모지 고르기</ThemedText>
              </Pressable>
            </>
          )}
        </View>
      </Modal>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: Radius.chip, paddingHorizontal: 10, minHeight: 32 },
  pressed: { transform: [{ scale: 0.96 }] },
  mineCount: { color: Palette.accentInk, fontWeight: '700' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(25,31,40,0.4)' },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '45%', padding: 12, paddingBottom: 32,
    backgroundColor: Palette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  // 키보드로 고를 땐 키보드에 가리지 않게 위쪽에
  sheetTop: { bottom: undefined, top: 120, left: 24, right: 24, padding: 20, gap: 12, borderRadius: 24, ...Ui.float },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  cell: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.chip },
  cellPressed: { backgroundColor: Palette.accentSoft },
  emoji: { fontSize: 30, lineHeight: 38 },
  more: { alignItems: 'center', paddingTop: 12 },
  input: { height: 56, ...Ui.input, paddingHorizontal: 16, fontSize: 28, textAlign: 'center' },
});
