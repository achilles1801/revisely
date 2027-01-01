import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useSearchText } from '../../hooks/useSearchText';
import { useHaptics } from '../../design/haptics';
import { revoBackend } from '../../lib/revo/backend';
import { historyLine, historySections } from '../../lib/revo/history';
import type { RevoChat, RevoMemoryItem, RevoSettings } from '../../lib/revo/types';
import { PillButton } from '../v2/PillButton';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import { Toggle } from '../v2/TopBar';
import { RevoMark } from './RevoMark';
import { RevoSubHeader } from './RevoParts';
import { t, formatDate } from '../../i18n';
import { openWebPage } from '../../lib/openWebPage';
import { forwardIcon, wordsStart, startInput } from '../../i18n/direction';

export const REVO_PRIVACY_URL = 'https://revisely.app/privacy/#revo';

/** Conversations by day, with search; ✎ starts a new one. Days in review sit among them. */
/** A chat's title in History: a Day in review in the app's language (the server stores it in English), else as kept. */
const chatTitle = (c: RevoChat) => (c.kind === 'review' ? t('revo.parts.review') : c.title);

export function RevoHistory({
  uid,
  onBack,
  onOpen,
  onNew,
}: {
  uid: string;
  onBack: () => void;
  onOpen: (chatId: string) => void;
  onNew: () => void;
}) {
  const { palette } = useTheme();
  const [chats, setChats] = useState<RevoChat[] | null>(null);
  const { text: q, field: searchField } = useSearchText();
  const backend = revoBackend();
  useEffect(() => backend.watchChats(uid, setChats), [backend, uid]);
  const sections = useMemo(() => historySections(chats ?? [], new Date(), q), [chats, q]);
  return (
    <View style={styles.fill}>
      <View style={styles.gutter}>
        <RevoSubHeader title={t('revo.history')} onBack={onBack} right={{ icon: 'create-outline', label: t('revo.historyPage.newChat'), onPress: onNew, testID: 'revo-new-chat' }} />
        <View style={[styles.search, { backgroundColor: palette.bubble }]}>
          <Ionicons name="search" size={20} color={palette.secondary} />
          <TextInput
            {...searchField}
            placeholder={t('revo.historyPage.search')}
            placeholderTextColor={palette.secondary}
            style={[styles.searchInput, startInput(), { color: palette.text }]}
            returnKeyType="search"
            accessibilityLabel={t('revo.historyPage.search')}
            testID="revo-history-search"
          />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.listPad} keyboardShouldPersistTaps="handled" testID="revo-history-list">
        {chats != null && sections.length === 0 ? (
          <Text style={[styles.empty, { color: palette.secondary }]} testID="revo-history-empty">
            {q ? t('revo.historyPage.noMatch') : t('revo.historyPage.empty')}
          </Text>
        ) : null}
        {sections.map((s) => (
          <View key={s.title} style={styles.section}>
            <Text style={[styles.sectionTitle, { color: palette.secondary }]} accessibilityRole="header">
              {s.title}
            </Text>
            {s.chats.map((c, i) => (
              <Tap
                key={c.id}
                onPress={() => onOpen(c.id)}
                style={[styles.row, i > 0 && { borderTopColor: palette.separator, borderTopWidth: StyleSheet.hairlineWidth }]}
                accessibilityRole="button"
                accessibilityLabel={`${chatTitle(c)}, ${historyLine(c)}`}
                testID={`revo-chat-${c.id}`}
              >
                <Ionicons name={c.kind === 'review' ? 'moon-outline' : 'chatbubble-ellipses-outline'} size={24} color={palette.secondary} />
                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, wordsStart(chatTitle(c)), { color: palette.text }]} numberOfLines={2}>
                    {chatTitle(c)}
                  </Text>
                  <Text style={[styles.rowLine, { color: palette.secondary }]}>{historyLine(c)}</Text>
                </View>
                <Ionicons name={forwardIcon()} size={18} color={palette.secondary} />
              </Tap>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const sourceLine = (m: RevoMemoryItem, today: string) => {
  if (m.source === 'review') return t('revo.memoryPage.fromActivity');
  if (m.day === today) return t('revo.memoryPage.fromChatToday');
  return t('revo.memoryPage.fromChatOn', {
    date: formatDate(new Date(`${m.day}T12:00:00`), { day: 'numeric', month: 'short' }, 'device'),
  });
};

/** What Revo remembers: each item can be deleted; a switch turns memory off; Clear deletes all. */
export function RevoMemory({ uid, settings, today, onBack }: { uid: string; settings: RevoSettings; today: string; onBack: () => void }) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const backend = revoBackend();
  const [items, setItems] = useState<RevoMemoryItem[] | null>(null);
  const [memoryOn, setMemoryOn] = useState(settings.memoryOn);
  useEffect(() => backend.watchMemory(uid, setItems), [backend, uid]);
  useEffect(() => setMemoryOn(settings.memoryOn), [settings.memoryOn]);
  const clearAll = () =>
    Alert.alert(t('revo.memoryPage.clearTitle'), t('revo.memoryPage.clearBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('revo.memoryPage.clear'),
        style: 'destructive',
        onPress: () => {
          haptics.warning();
          void backend.clear('memory');
        },
      },
    ]);
  return (
    <View style={styles.fill}>
      <View style={styles.gutter}>
        <RevoSubHeader title={t('revo.memory')} onBack={onBack} />
      </View>
      <ScrollView contentContainerStyle={styles.listPad}>
        <View style={[styles.switchCard, { backgroundColor: palette.bubble }]}>
          <View style={styles.rowText}>
            {/* As Settings' rows (SET-6): its name stops at 1.6 and its line at 1.4, so no word breaks beside the switch. */}
            <Text style={[styles.switchTitle, { color: palette.text }]} maxFontSizeMultiplier={1.6}>
              {t('revo.memoryPage.letRemember')}
            </Text>
            <Text style={[styles.rowLine, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
              {t('revo.memoryPage.letRememberSub')}
            </Text>
          </View>
          <Toggle
            value={memoryOn}
            onValueChange={(v) => {
              setMemoryOn(v);
              backend.setOptions({ memoryOn: v }).catch(() => setMemoryOn(!v));
            }}
            accessibilityLabel={t('revo.memoryPage.letRemember')}
            testID="revo-memory-switch"
          />
        </View>
        <Text style={[styles.sectionTitle, styles.memoryHead, { color: palette.secondary }]} accessibilityRole="header">
          {t('revo.memoryPage.remembers')}
        </Text>
        {items != null && items.length === 0 ? (
          <Text style={[styles.empty, { color: palette.secondary }]} testID="revo-memory-empty">
            {t('revo.memoryPage.empty')}
          </Text>
        ) : null}
        {(items ?? []).map((m, i) => (
          <View key={m.id} style={[styles.memoryRow, i > 0 && { borderTopColor: palette.separator, borderTopWidth: StyleSheet.hairlineWidth }]} testID={`revo-memory-${m.id}`}>
            <View style={styles.rowText}>
              <Text style={[styles.memoryText, wordsStart(m.text), { color: palette.text }]}>{m.text}</Text>
              <Text style={[styles.rowLine, { color: palette.secondary }]}>{sourceLine(m, today)}</Text>
            </View>
            <Tap
              onPress={() => void backend.deleteMemory(uid, m.id)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('revo.memoryPage.deleteItem', { text: m.text })}
              testID={`revo-memory-delete-${m.id}`}
            >
              <Ionicons name="trash-outline" size={22} color={palette.secondary} />
            </Tap>
          </View>
        ))}
        {items != null && items.length > 0 ? (
          <Tap onPress={clearAll} style={styles.clear} accessibilityRole="button" testID="revo-memory-clear">
            <Text style={[styles.clearText, { color: palette.red }]}>{t('revo.memoryPage.clearAll')}</Text>
          </Tap>
        ) : null}
      </ScrollView>
    </View>
  );
}

type OptInRow = { icon: keyof typeof Ionicons.glyphMap; title: string; line: string };

/**
 * What the opt-in says is sent, to whom, and what isn't (REVO-21). Apple's 5.1.2(i) asks an app to
 * name the AI a user's data goes to before it is sent. Keep every line true to what the server sends
 * (functions/src/revo/prompt.ts: no name, email or account id; ratings only with Smart Tracking) and to
 * Anthropic's commercial terms (no training on API inputs or outputs).
 */
export function optInRows(smartTracking: boolean): OptInRow[] {
  return [
    {
      icon: 'stats-chart-outline',
      title: t('revo.optIn.totals'),
      // With Smart Tracking off there are no ratings to send, so no weak spots (REVO-36).
      line: smartTracking ? t('revo.optIn.totalsLineSmart') : t('revo.optIn.totalsLine'),
    },
    {
      icon: 'cloud-outline',
      title: t('revo.optIn.claude'),
      line: t('revo.optIn.claudeLine'),
    },
    {
      icon: 'lock-closed-outline',
      title: t('revo.optIn.private'),
      line: t('revo.optIn.privateLine'),
    },
    { icon: 'settings-outline', title: t('revo.optIn.off'), line: t('revo.optIn.offLine') },
  ];
}

/** The first time: what Revo is, what it is sent, who answers, what isn't sent, and how to turn it off. */
export function RevoOptIn({
  onTurnOn,
  onNotNow,
  busy,
  error,
  smartTracking = true,
}: {
  onTurnOn: () => void;
  onNotNow: () => void;
  busy: boolean;
  error: string | null;
  smartTracking?: boolean;
}) {
  const { palette } = useTheme();
  // A smaller mark on short phones (an iPhone SE), so more of what is sent shows above the buttons.
  const short = useWindowDimensions().height < SHORT_SCREEN;
  return (
    <View style={styles.fill} testID="revo-optin">
      <ScrollView contentContainerStyle={styles.optIn}>
        <RevoMark size={short ? 84 : 120} style={short ? styles.optInMarkShort : styles.optInMark} />
        <Text style={[styles.optInTitle, { color: palette.text }]} accessibilityRole="header">
          {t('revo.meet')}
        </Text>
        <Text style={[styles.optInBody, { color: palette.secondary }]}>
          {smartTracking
            ? t('revo.optIn.bodySmart')
            : t('revo.optIn.body')}
        </Text>
        <View style={styles.optInRows}>
          {optInRows(smartTracking).map((r) => (
            <View key={r.title} style={styles.optInRow}>
              <View style={[styles.optInIcon, { backgroundColor: palette.bubble }]}>
                <Ionicons name={r.icon} size={22} color={palette.text} />
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.optInRowTitle, { color: palette.text }]}>{r.title}</Text>
                <Text style={[styles.optInRowLine, { color: palette.secondary }]}>{r.line}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      {/* Always on screen, under what scrolls: on an iPhone SE the button was below the fold. */}
      <View style={styles.optInFoot} testID="revo-optin-foot">
        {error ? (
          <Text style={[styles.rowLine, styles.center, { color: palette.red }]} maxFontSizeMultiplier={FOOT_MAX} testID="revo-optin-error">
            {error}
          </Text>
        ) : null}
        <PillButton title={t('revo.optIn.turnOn')} onPress={onTurnOn} size="lg" busy={busy} testID="revo-turn-on" />
        <Tap onPress={onNotNow} style={styles.notNow} accessibilityRole="button" testID="revo-not-now">
          <Text style={[styles.notNowText, { color: palette.text }]} maxFontSizeMultiplier={FOOT_MAX}>
            {t('common.notNow')}
          </Text>
        </Tap>
        <Text style={[styles.fine, { color: palette.secondary }]} maxFontSizeMultiplier={FOOT_MAX}>
          {t('revo.optIn.mistakes')}{' '}
          <Text style={{ color: palette.link }} maxFontSizeMultiplier={FOOT_MAX} onPress={() => void openWebPage(REVO_PRIVACY_URL)} accessibilityRole="link">
            {t('revo.optIn.howData')}
          </Text>
        </Text>
      </View>
    </View>
  );
}

/** The opt-in's foot is always on screen, so its text stops growing, as a sheet's foot does (SHEET-3). */
const FOOT_MAX = 1.4;

/** Below this height (points), the opt-in's mark is smaller. */
export const SHORT_SCREEN = 740;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gutter: { paddingHorizontal: 16 },
  listPad: { paddingHorizontal: 16, paddingBottom: 24 },
  center: { textAlign: 'center' },
  search: { height: 44, borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8, marginTop: 8, marginBottom: 6 },
  searchInput: { flex: 1, fontSize: 17 },
  empty: { fontSize: 15, lineHeight: 21, paddingVertical: 16 },
  section: { marginTop: 18 },
  sectionTitle: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 17, lineHeight: 22 },
  rowLine: { fontSize: 14, lineHeight: 19 },
  switchCard: { borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  switchTitle: { fontSize: 17, fontWeight: '600' },
  memoryHead: { marginTop: 24, marginBottom: 6 },
  memoryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14 },
  memoryText: { fontSize: 17, lineHeight: 23 },
  clear: { alignItems: 'center', paddingVertical: 24 },
  clearText: { fontSize: 17, fontWeight: '600' },
  optIn: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 12, flexGrow: 1 },
  optInMark: { alignSelf: 'center', marginBottom: 20 },
  optInMarkShort: { alignSelf: 'center', marginBottom: 12 },
  optInTitle: { fontSize: 30, fontWeight: '700', textAlign: 'center' },
  optInBody: { fontSize: 17, lineHeight: 23, textAlign: 'center', marginTop: 8, paddingHorizontal: 12 },
  optInRows: { gap: 18, marginTop: 28 },
  optInRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  optInIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  optInRowTitle: { fontSize: 17, fontWeight: '600' },
  optInRowLine: { fontSize: 15, lineHeight: 20 },
  optInFoot: { paddingHorizontal: 16, paddingTop: 12, gap: 6 },
  notNow: { alignItems: 'center', paddingVertical: 12 },
  notNowText: { fontSize: 17, fontWeight: '600' },
  fine: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
