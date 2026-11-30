import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { StatusPill } from '@/components/status-pill';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Palette, Radius, Spacing, Ui } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDay, friendlyError, SLOT_LABEL, STATUS_LABEL, type Party, type Slot } from '@/lib/party';
import { supabase } from '@/lib/supabase';

type Row = Party & { final_date: string | null; final_slot: Slot | null; final_place: { name: string } | null };

export default function HomeScreen() {
  const theme = useTheme();
  const [nickname, setNickname] = useState('');
  const [parties, setParties] = useState<Row[] | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'join' | null>(null);

  // 화면에 돌아올 때마다 새로 불러온다 (파티 화면에서 돌아온 경우 등)
  useFocusEffect(
    useCallback(() => {
      supabase.auth.getUser().then(async ({ data }) => {
        if (!data.user) return;
        const { data: profile } = await supabase.from('profiles').select('nickname').eq('id', data.user.id).single();
        setNickname(profile?.nickname ?? '');
      });
      // RLS가 내가 속한 파티만 돌려준다
      supabase
        .from('parties')
        .select('id, code, host_id, status, created_at, final_date, final_slot, final_place:places!final_place_id(name)')
        .order('created_at', { ascending: false })
        .then(({ data }) => setParties((data as unknown as Row[] | null) ?? []));
    }, []),
  );

  const joinParty = async () => {
    setBusy('join');
    const { data, error } = await supabase.rpc('join_party', { p_code: code });
    setBusy(null);
    if (error) return Alert.alert('참여하지 못했어요', friendlyError(error));
    setCode('');
    router.push({ pathname: '/party/[id]', params: { id: data, welcome: 'joined' } });
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView edges={['top']} style={styles.container}>
        <FlatList
          contentContainerStyle={styles.content}
          data={parties ?? []}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.hello}>
                <ThemedText style={styles.brand}>muggle</ThemedText>
                <ThemedText type="title">{nickname ? `${nickname}님,\n어디서 만날까요?` : '어디서 만날까요?'}</ThemedText>
              </View>

              <View style={styles.card}>
                <Button title="새 파티 만들기" onPress={() => router.push('/new')} />
                <View style={styles.divider}>
                  <View style={styles.line} />
                  <ThemedText type="small" themeColor="muted">초대 코드가 있다면</ThemedText>
                  <View style={styles.line} />
                </View>
                <View style={styles.joinRow}>
                  <TextInput
                    value={code}
                    onChangeText={(t) => setCode(t.toUpperCase())}
                    placeholder="코드 6자리"
                    placeholderTextColor={theme.muted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={6}
                    accessibilityLabel="초대 코드"
                    style={[styles.input, { color: theme.text, letterSpacing: code ? 4 : 0 }]}
                  />
                  <Button title="참여" variant="secondary" onPress={joinParty} disabled={code.length !== 6} busy={busy === 'join'} />
                </View>
              </View>

              {parties && (
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.section}>
                  {parties.length ? `내 파티 ${parties.length}` : '아직 참여한 파티가 없어요'}
                </ThemedText>
              )}
            </View>
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 5) * 50).duration(300)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`파티 ${item.code}, ${STATUS_LABEL[item.status]}`}
                onPress={() => router.push(`/party/${item.id}`)}
                style={({ pressed }) => [styles.row, pressed && Ui.pressed]}>
                <View style={styles.rowText}>
                  <ThemedText style={styles.code}>{item.code}</ThemedText>
                  {item.status === 'closed' && item.final_date && item.final_slot ? (
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {formatDay(item.final_date)} {SLOT_LABEL[item.final_slot]}{item.final_place ? `, ${item.final_place.name}` : ''}
                    </ThemedText>
                  ) : null}
                </View>
                <StatusPill status={item.status} />
                <ChevronRight size={20} strokeWidth={2} color={Palette.muted} />
              </Pressable>
            </Animated.View>
          )}
          ListFooterComponent={
            <View style={styles.footer}>
              {nickname ? <ThemedText type="small" themeColor="muted">{nickname}</ThemedText> : null}
              <Pressable accessibilityRole="button" onPress={() => supabase.auth.signOut()} hitSlop={12}>
                <ThemedText type="small" themeColor="muted" style={styles.underline}>로그아웃</ThemedText>
              </Pressable>
            </View>
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.twoHalf },
  header: { gap: Spacing.four, marginBottom: Spacing.one },
  hello: { gap: Spacing.two, marginTop: Spacing.three },
  brand: { fontSize: 15, fontWeight: '800', color: Palette.accent, letterSpacing: -0.2 },
  card: { ...Ui.card, padding: Spacing.threeHalf, gap: Spacing.three },
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.twoHalf },
  line: { flex: 1, height: 1, backgroundColor: Palette.line },
  section: { marginTop: Spacing.two },
  joinRow: { flexDirection: 'row', gap: Spacing.two },
  input: { flex: 1, height: 52, ...Ui.input, paddingHorizontal: Spacing.three, fontSize: 16, fontWeight: '600' },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.twoHalf, minHeight: 72,
    paddingHorizontal: Spacing.threeHalf, paddingVertical: Spacing.three, ...Ui.card, borderRadius: Radius.card,
  },
  rowText: { flex: 1, gap: 2 },
  code: { fontWeight: '700', fontSize: 18, letterSpacing: 1.5, fontVariant: ['tabular-nums'] },
  footer: { alignItems: 'center', gap: Spacing.one, padding: Spacing.five },
  underline: { textDecorationLine: 'underline' },
});
