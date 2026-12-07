// Pace, version "Answer first" (ACT-68; Majd, Dec 6 2026: "i rly just wanna how long it takes me to x on y thing in a simple manner";
// "i need the use to be easy especially since we're a phone app"). It opens on the answer for what they are doing now: the question in
// one line, the answer big, where it comes from in one quiet line. One tap on the question opens one sheet that changes both its parts:
// what they do (revising, reading, memorizing) and what of (a page, a surah, a juz, all their pages), the search first. No dates, no
// clock, no chips. Every number is lib/pace's, as Current's page has it.

import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable as NativePress } from 'react-native-gesture-handler';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber, t } from '../../i18n';
import { startInput } from '../../i18n/direction';
import type { TimeKind } from '../../lib/howLong/times';
import { keptIn, type Kept, type PacePlan, type Thing } from '../../lib/pace/answer';
import { answerSome, canAsk, kindsWith, nowDoing } from '../../lib/pace/answerFirst';
import { periods } from '../../lib/pace/periods';
import { saidOf, shortTime, spokenLine, thingWords, title, under } from '../../lib/pace/words';
import { surahName } from '../../lib/passages';
import { surahPages } from '../../lib/howLong/parts';
import { getPageCountForJuz } from '../../lib/quranData';
import { findPlaces, type Place } from '../../lib/shelf/find';
import { radiusV2, typeV2 } from '../../theme/v2';
import { ChromeText } from '../activity/ChromeText';
import { NameValue } from '../v2/NameValue';
import { Sheet } from '../v2/Sheet';
import { shrinkToFit } from '../v2/shrinkToFit';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import type { PaceData } from './PacePage';

const KIND_WORDS: Record<TimeKind, 'pace.revising' | 'pace.reading' | 'pace.memorizing'> = { revise: 'pace.revising', read: 'pace.reading', memorize: 'pace.memorizing' };

/** What each account asked last, while the app runs: it opens there again. */
const lastAsked = new Map<string, { kind: TimeKind; thing: Thing }>();

/** The answer in a few words: "about 12 min", "1 h 5 min"; null when it isn't known. */
export function answerWords(a: ReturnType<typeof answerSome>): string | null {
  if (a.minutes == null) return null;
  const time = shortTime(a);
  return a.about || a.days.length !== 1 ? t('pace.answer.about', { time }) : t('pace.answer.exact', { time });
}

export function AnswerFirst({ sources, today, from, memorized, plan, counted, uid, finding = false, onFound }: PaceData & { finding?: boolean; onFound?: () => void }) {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const period = useMemo(() => periods(today, from)[0], [today, from]);
  const kinds = useMemo(() => kindsWith(sources, period, memorized), [sources, period, memorized]);
  const last = uid ? lastAsked.get(uid) : undefined;
  const [asked, setAsked] = useState<{ kind: TimeKind; thing: Thing | null }>(last ?? { kind: kinds[0] ?? 'revise', thing: null });
  const kind = kinds.includes(asked.kind) ? asked.kind : (kinds[0] ?? 'revise');
  const kept = useMemo(() => keptIn(sources, kind, period, memorized), [sources, kind, period, memorized]);
  const thing = useMemo(() => (asked.thing && askable(kept, plan, asked.thing) ? asked.thing : nowDoing(kept, plan)), [asked.thing, kept, plan]);
  useEffect(() => {
    if (uid) lastAsked.set(uid, { kind, thing });
  }, [uid, kind, thing]);
  const [sheet, setSheet] = useState(false);
  const a = useMemo(() => answerSome(kept, thing, plan), [kept, thing, plan]);

  if (kinds.length === 0) {
    return (
      <View style={styles.empty} testID="pace-answer-page">
        <ChromeText style={[typeV2.title, styles.centered, { color: palette.text }]}>{t('pace.empty')}</ChromeText>
        <ChromeText style={[typeV2.body, styles.centered, styles.emptyLine, { color: palette.secondary }]} testID="pace-answer-empty">
          {counted ? t('pace.emptyLine') : t('howLong.notCounted')}
        </ChromeText>
      </View>
    );
  }

  const question = spokenLine(title(kind, thing, a, plan)[0]);
  const said = answerWords(a);
  const where = whereFrom(thing, a, { period, today, plan, rate: plan?.perDay ?? 1 });
  const big = width >= 400 ? 64 : width >= 360 ? 56 : 48;
  return (
    <View style={styles.page} testID="pace-answer-page">
      <Tap
        onPress={() => setSheet(true)}
        accessibilityRole="button"
        accessibilityLabel={question}
        accessibilityHint={t('pace.answer.change')}
        style={[styles.question, { backgroundColor: palette.fill }]}
        testID="pace-answer-question"
      >
        <ChromeText style={[typeV2.name, styles.questionText, { color: palette.text }]} numberOfLines={2}>
          {question}
        </ChromeText>
        <Ionicons name="chevron-down" size={18} color={palette.secondary} />
      </Tap>
      <Text
        {...shrinkToFit([styles.answer, { color: said ? palette.text : palette.secondary, fontSize: said ? big : big * 0.5, lineHeight: (said ? big : big * 0.5) * 1.15 }])}
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}
        accessibilityRole="header"
        testID="pace-answer-time"
      >
        {said ?? t('pace.answer.unknown')}
      </Text>
      {where ? (
        <ChromeText style={[typeV2.body, styles.centered, { color: palette.secondary }]} testID="pace-answer-where">
          {where}
        </ChromeText>
      ) : null}
      <AskSheet
        visible={sheet || finding}
        onClose={() => {
          setSheet(false);
          if (finding) onFound?.();
        }}
        kinds={kinds}
        kind={kind}
        kept={kept}
        plan={plan}
        onAsk={(next) => setAsked(next)}
      />
    </View>
  );
}

/** Whether a thing has an answer to ask for here: a page and all of it while there is one, a part while any of it was timed. */
function askable(k: Kept, plan: PacePlan | null, thing: Thing): boolean {
  const can = canAsk(k, plan);
  return thing.of === 'page' ? can.page : thing.of === 'all' ? can.all : can[thing.of].includes(thing.n);
}

/**
 * Where the answer comes from, in a line or two. A part with under half of it timed says so first, "From 4 of its 48 pages timed": its time
 * is the rest at the pace of those (ACT-68).
 */
export function whereFrom(thing: Thing, a: ReturnType<typeof answerSome>, o: Parameters<typeof under>[2]): string {
  const lines = under(thing, a, o).map(spokenLine);
  if (!a.some || a.pages == null || (thing.of !== 'surah' && thing.of !== 'juz')) return lines.join('\n');
  const all = thing.of === 'juz' ? getPageCountForJuz(thing.n) : surahPages(thing.n);
  const [have, timed] = [Math.max(1, Math.round(a.pages.have)), Math.max(1, Math.round(a.pages.timed))];
  const from = t(have < Math.round(all) ? 'pace.answer.fromYours' : 'pace.answer.fromSome', { count: have, n: formatNumber(timed) });
  // "N of its M pages" is in the line already said; the days and the period stay.
  return [from, lines[lines.length - 1]].join('\n');
}

type Row = Place & { name: string; value: string };

/** Words said inside a sentence ("all 305 pages") as a row's name: "All 305 pages". */
const asRow = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** The one sheet: what they do on top, then the search, then what of. */
function AskSheet({
  visible,
  onClose,
  kinds,
  kind,
  kept,
  plan,
  onAsk,
}: {
  visible: boolean;
  onClose: () => void;
  kinds: readonly TimeKind[];
  kind: TimeKind;
  kept: Kept;
  plan: PacePlan | null;
  onAsk: (asked: { kind: TimeKind; thing: Thing | null }) => void;
}) {
  const { palette } = useTheme();
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);
  const can = useMemo(() => canAsk(kept, plan), [kept, plan]);
  const rows: Row[] = useMemo(
    () =>
      [...can.surah.map((n) => ({ of: 'surah' as const, number: n })), ...can.juz.map((n) => ({ of: 'juz' as const, number: n }))].map((p) => ({
        ...p,
        name: p.of === 'juz' ? t('common.juzN', { n: formatNumber(p.number) }) : surahName(p.number),
        value: shortTime(answerSome(kept, { of: p.of, n: p.number }, plan)),
      })),
    [can, kept, plan],
  );
  const typed = query.trim() !== '';
  const found = typed ? findPlaces(query, rows) : rows;
  const ask = (thing: Thing) => {
    onAsk({ kind, thing });
    onClose();
  };
  const whole: { key: string; thing: Thing; name: string; value: string }[] = typed
    ? []
    : [
        ...(can.page ? [{ key: 'page', thing: { of: 'page' } as Thing, name: t('pace.chipPage'), value: shortTime(answerSome(kept, { of: 'page' }, plan)) }] : []),
        ...(can.all && plan ? [{ key: 'all', thing: { of: 'all' } as Thing, name: asRow(thingWords({ of: 'all' }, plan)), value: shortTime(answerSome(kept, { of: 'all' }, plan)) }] : []),
      ];
  // Gesture Handler's press, not React Native's responder: with the keyboard up, a row's first tap reached it and never pressed
  // (touch start and end on the row, no press-in; the E2E app log, Dec 7 2026), and only a second tap picked it.
  const line = (key: string, name: string, value: string, onPress: () => void, first: boolean) => (
    <NativePress
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${value}`}
      style={({ pressed }) => [styles.row, first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator }, pressed && styles.held]}
      testID={`pace-answer-row-${key}`}
    >
      <NameValue gap={12}>
        <ChromeText style={[typeV2.body, { color: palette.text }]}>{name}</ChromeText>
        <ChromeText style={[typeV2.body, { color: palette.secondary }]}>{value}</ChromeText>
      </NameValue>
    </NativePress>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pace.answer.sheetTitle')} headerRule="full" keyboard testID="pace-answer-sheet">
      <View style={styles.body}>
        <View style={styles.top}>
          {kinds.length > 1 ? (
            <View style={styles.kinds} accessibilityRole="tablist">
              {kinds.map((k) => (
                <Tap
                  key={k}
                  onPress={() => onAsk({ kind: k, thing: null })}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: k === kind }}
                  style={[styles.kind, k === kind ? { backgroundColor: palette.text } : { backgroundColor: palette.fill }]}
                  testID={`pace-answer-kind-${k}`}
                >
                  <ChromeText style={[typeV2.button, { color: k === kind ? palette.bg : palette.text }]} numberOfLines={1}>
                    {t(KIND_WORDS[k])}
                  </ChromeText>
                </Tap>
              ))}
            </View>
          ) : null}
          <View style={[styles.search, { backgroundColor: palette.fill }]}>
            <Ionicons name="search" size={18} color={palette.secondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('pace.answer.search')}
              placeholderTextColor={palette.secondary}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel={t('pace.answer.search')}
              maxFontSizeMultiplier={1.4}
              style={[typeV2.body, styles.input, startInput(), { color: palette.text }]}
              testID="pace-answer-search"
            />
          </View>
        </View>
        {/* The rows scroll under the search, which stays put: a result takes the first tap with the keyboard up, as in Revo's attach sheet.
            In one scroll view with the field, the first tap only put the keyboard away (the E2E app log, Dec 7 2026). */}
        <ScrollView
          style={styles.rows}
          contentContainerStyle={styles.rowsIn}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          testID="pace-answer-rows"
        >
          {whole.map((w, i) => line(w.key, w.name, w.value, () => ask(w.thing), i === 0))}
          {found.map((r, i) => line(`${r.of}-${r.number}`, r.name, r.value, () => ask({ of: r.of, n: r.number }), i === 0 && whole.length === 0))}
          {typed && found.length === 0 ? (
            <ChromeText style={[typeV2.body, styles.none, { color: palette.secondary }]} testID="pace-answer-none">
              {t('pace.answer.none')}
            </ChromeText>
          ) : null}
        </ScrollView>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 28, rowGap: 14 },
  question: { flexDirection: 'row', alignItems: 'center', columnGap: 6, minHeight: 44, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 8, maxWidth: '100%' },
  questionText: { flexShrink: 1, textAlign: 'center', fontWeight: '600' },
  answer: { fontWeight: '700', textAlign: 'center', alignSelf: 'stretch', fontVariant: ['tabular-nums'] },
  centered: { textAlign: 'center' },
  empty: { paddingHorizontal: 24, paddingTop: 28, alignItems: 'center' },
  emptyLine: { paddingTop: 8 },
  body: { flexShrink: 1, paddingTop: 12 },
  top: { rowGap: 10, paddingBottom: 10 },
  rows: { flexGrow: 0, flexShrink: 1 },
  rowsIn: { paddingBottom: 12 },
  held: { opacity: 0.55 },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  kind: { minHeight: 44, borderRadius: 22, paddingHorizontal: 14, justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: radiusV2.media, paddingHorizontal: 12 },
  input: { flex: 1, paddingVertical: 8 },
  row: { minHeight: 48, paddingVertical: 12, justifyContent: 'center' },
  none: { marginTop: 8 },
});
