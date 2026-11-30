// Coverage's own page (ACT-47, ACT-48; Revisely Dev's one Activity tab; Majd, Nov 30 2026: "The sun: Chosen", boards
// ~/Documents/revisely-today-mocks/gaps-nov30-4): the sun, one line that says how it stands, and one action. Gaps' page is in it:
// what hasn't come round is a slice out of the sun. A finger changes the words in place; the list button (the screen's) has every
// surah and its date.

import React, { useCallback, useMemo, useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { currentLanguage, t } from '../../i18n';
import { coverageCycleCount } from '../../lib/insightsRange';
import { lastRevisedRows } from '../../lib/lastRevised';
import { spokenText } from '../../lib/passages';
import type { SunData } from '../../lib/sunData';
import { roundDays, sunBox, sunPages, sunSays, sunSurah, type SunPage as Page, type SunSurah } from '../../lib/sunView';
import { roundsWords, sunLabel, sunRounds, sunWords, surahValue, surahWords, type SunWords } from '../../lib/sunWords';
import { allFirstTomorrow } from '../../lib/weakSpotActions';
import { useTabBarFootprint } from '../../navigation/TabBar';
import { useRevoFootprint } from '../../lib/revo/presence';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { FirstTomorrowDone } from './FirstTomorrowDone';
import { QuranSun, type SunStep, type SunTarget } from './QuranSun';

/** The top bar over it (v2/TopBar). */
const BAR = 48;

export function SunPage({
  sun,
  revised,
  firstTomorrow,
  onReviseTomorrow,
  onAddToPlan,
  onStartToday,
}: {
  sun: SunData;
  /** The revisions since the account's first day; null until they are in (the number in the middle waits for them, ACT-36). */
  revised: readonly { day?: string; countsFor: string; pages: number[] }[] | null;
  firstTomorrow?: ReadonlySet<number>;
  onReviseTomorrow: (pages: number[]) => void;
  onAddToPlan?: (pages: number[]) => void;
  onStartToday?: () => void;
}) {
  const { input } = sun;
  const { today } = input;
  const pages = useMemo(() => sunPages(input), [input]);
  const days = useMemo(() => roundDays(pages, input.cycleDays), [pages, input.cycleDays]);
  const says = useMemo(() => sunSays(input, pages), [input, pages]);
  const todayLeft = sun.todayLeft && onStartToday != null;
  const words = useMemo(
    () => sunWords(says, { today, perDay: sun.perDay, firstRoundUntil: sun.firstRoundUntil, todayLeft }),
    [says, today, sun.perDay, sun.firstRoundUntil, todayLeft],
  );
  const n = useMemo(() => (revised && pages.length > 0 ? coverageCycleCount([...revised], today, pages.length) : null), [revised, today, pages.length]);
  const rounds = useMemo(() => (n == null ? null : sunRounds(n)), [n]);
  const rows = useMemo(() => lastRevisedRows('surah', input), [input]);
  const byPage = useMemo(() => new Map(pages.map((p) => [p.page, p])), [pages]);
  const steps = useMemo(() => voiceSteps(says, rows.map((r) => sunSurah(r.number, rows, byPage)!), byPage, rows), [says, rows, byPage]);

  const room = useRoom(words.action != null);
  // The surah (or the middle) the finger rests on.
  const [at, setAt] = useState<SunTarget>(null);
  const onRest = useCallback((next: SunTarget) => setAt(next), []);
  const touched = at == null ? null : at === 'middle' ? (n == null ? null : roundsWords(n, sun.since)) : surahWords(at, sunSurah(at, rows, byPage), today);

  const first = words.action?.kind === 'first' ? words.action.pages : null;
  const done = first != null && allFirstTomorrow(first, firstTomorrow ?? new Set());
  return (
    <View style={styles.page} testID="insights-coverage">
      <View style={{ marginTop: room.box >= 400 ? 4 : -6 }}>
        <QuranSun
          pages={pages}
          days={days}
          size={room.box}
          fontScale={room.fontScale}
          mirrored={I18nManager.isRTL}
          rounds={rounds}
          label={sunLabel(n)}
          hint={t('sun.hint')}
          steps={steps}
          onRest={onRest}
        />
      </View>
      <View style={[styles.words, { paddingHorizontal: room.fontScale > 1.2 || room.small ? 18 : 24, marginTop: room.small ? -8 : 0 }]}>
        {/* At rest it keeps its room while the finger's words are over it, so nothing under them moves. */}
        <View
          style={touched ? styles.under : null}
          pointerEvents={touched ? 'none' : 'auto'}
          accessibilityElementsHidden={touched != null}
          importantForAccessibility={touched ? 'no-hide-descendants' : 'auto'}
          testID="sun-rest"
        >
          <Words words={words} size={room.title} testID="sun-words" />
          {words.action ? (
            <View style={styles.action}>
              {first && done ? (
                <FirstTomorrowDone pill centred testID="sun-first-tomorrow-done" onAddToPlan={onAddToPlan ? () => onAddToPlan(first) : undefined} />
              ) : (
                <Action
                  label={words.action.label}
                  onPress={first ? () => onReviseTomorrow(first) : () => onStartToday?.()}
                  side={room.small ? 18 : 26}
                  testID={first ? 'sun-first-tomorrow' : 'sun-start-today'}
                />
              )}
            </View>
          ) : null}
        </View>
        {touched ? (
          <View style={[styles.over, { paddingHorizontal: room.fontScale > 1.2 || room.small ? 18 : 24 }]} pointerEvents="none">
            <Words words={touched} size={room.title} testID="sun-touched" />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The box's side on this screen: between the bar at the top and what is at the bottom (the tab bar, Revo's button). */
function useRoom(action: boolean): { box: number; fontScale: number; small: boolean; title: number } {
  const { width, height, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const bottom = useTabBarFootprint() + useRevoFootprint();
  return {
    box: sunBox({ width, height: height - top - BAR - bottom, fontScale, action }),
    fontScale,
    small: width < 400,
    // A name is one piece ("Al-Mumtahanah"): at 27 and the largest text it is wider than a zoomed SE.
    title: width >= 400 ? 30 : width >= 360 ? 27 : 24,
  };
}

/** The solid pill (v2/PillButton's look), whose words go on to a second line where a small phone's text is large: never cut. */
function Action({ label, onPress, side, testID }: { label: string; onPress: () => void; side: number; testID: string }) {
  const { palette } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.pill, { backgroundColor: palette.primary, paddingHorizontal: side }]} testID={testID}>
      <ChromeText style={[typeV2.button, styles.pillText, { color: palette.onPrimary }]}>{label}</ChromeText>
    </Tap>
  );
}

function Words({ words, size, testID }: { words: Pick<SunWords, 'title' | 'lines'>; size: number; testID: string }) {
  const { palette } = useTheme();
  // Arabic's letters and marks are taller than a line of 1.2 (WORD-3).
  const arabic = currentLanguage() === 'ar';
  const tall = arabic ? 1.4 : 1.2;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={spokenText([words.title, ...words.lines].join('. ').replace(/\.\./g, '.'))} testID={testID}>
      <ChromeText style={[styles.title, { color: palette.text, fontSize: size, lineHeight: Math.round(size * tall), letterSpacing: arabic ? 0 : -0.5 }]}>
        {words.title}
      </ChromeText>
      {words.lines.map((line, i) => (
        <ChromeText key={i} style={[styles.line, i === 0 && styles.lineFirst, { color: palette.secondary }]} testID={`${testID}-line-${i}`}>
          {line}
        </ChromeText>
      ))}
    </View>
  );
}

/** VoiceOver's surahs: the late ones, longest first, then the rest in the mushaf's order. */
function voiceSteps(
  says: ReturnType<typeof sunSays>,
  surahs: readonly SunSurah[],
  byPage: ReadonlyMap<number, Page>,
  rows: readonly { number: number; pages: { page: number }[] }[],
): SunStep[] {
  const anyLate = new Set(rows.filter((r) => r.pages.some((p) => byPage.get(p.page)?.late)).map((r) => r.number));
  const named = says.kind === 'late' ? says.surahs.map((s) => s.surah) : [];
  const late = [...named, ...[...anyLate].filter((s) => !named.includes(s)).sort((a, b) => a - b)];
  const of = new Map(surahs.map((s) => [s.surah, s]));
  const rest = [...of.keys()].filter((s) => !anyLate.has(s)).sort((a, b) => a - b);
  return [...late, ...rest].map((s) => ({ surah: s, value: surahValue(of.get(s)!, anyLate.has(s)) }));
}

const styles = StyleSheet.create({
  page: { alignItems: 'center' },
  words: { alignSelf: 'stretch' },
  under: { opacity: 0 },
  over: { position: 'absolute', top: 0, start: 0, end: 0 },
  title: { textAlign: 'center', fontWeight: '700' },
  line: { textAlign: 'center', fontSize: 17, lineHeight: 22 },
  lineFirst: { paddingTop: 3 },
  action: { paddingTop: 16, alignItems: 'center' },
  pill: { minHeight: 48, borderRadius: 24, paddingVertical: 10, justifyContent: 'center', alignItems: 'center', maxWidth: '100%' },
  pillText: { textAlign: 'center' },
});
