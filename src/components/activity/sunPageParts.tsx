// What Coverage's page is made of however one moves round its sun (ACT-47): what it stands on, its room, and the words under it with
// their one action.

import React, { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { currentLanguage } from '../../i18n';
import { coverageCycleCount } from '../../lib/insightsRange';
import { lastRevisedRows } from '../../lib/lastRevised';
import { spokenText } from '../../lib/passages';
import { useRevoFootprint } from '../../lib/revo/presence';
import type { SunData } from '../../lib/sunData';
import { roundDays, sunBox, sunPages, sunSays } from '../../lib/sunView';
import { sunRounds, sunWords, type SunWords } from '../../lib/sunWords';
import { allFirstTomorrow } from '../../lib/weakSpotActions';
import { useTabBarFootprint } from '../../navigation/TabBar';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { FirstTomorrowDone } from './FirstTomorrowDone';

/** The top bar over it (v2/TopBar). */
export const BAR = 48;

export interface SunPageProps {
  sun: SunData;
  /** The revisions since the account's first day; null until they are in (the number in the middle waits for them, ACT-36). */
  revised: readonly { day?: string; countsFor: string; pages: number[] }[] | null;
  firstTomorrow?: ReadonlySet<number>;
  onReviseTomorrow: (pages: number[]) => void;
  onAddToPlan?: (pages: number[]) => void;
  onStartToday?: () => void;
}

/** What the page stands on, however one moves round it. */
export function useSunFacts({ sun, revised, onStartToday }: Pick<SunPageProps, 'sun' | 'revised' | 'onStartToday'>) {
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
  const n = useMemo(
    () => (revised && pages.length > 0 ? coverageCycleCount([...revised], today, pages.length) : null),
    [revised, today, pages.length],
  );
  const rounds = useMemo(() => (n == null ? null : sunRounds(n)), [n]);
  const rows = useMemo(() => lastRevisedRows('surah', input), [input]);
  const byPage = useMemo(() => new Map(pages.map((p) => [p.page, p])), [pages]);
  return { pages, days, says, words, n, rounds, rows, byPage, today };
}

/** The words under the sun: the sentence and its one action, or over them what is lit. */
export function SunSays({
  words,
  touched,
  room,
  style,
  onAction,
  firstTomorrow,
  onReviseTomorrow,
  onAddToPlan,
  onStartToday,
}: Pick<SunPageProps, 'firstTomorrow' | 'onReviseTomorrow' | 'onAddToPlan' | 'onStartToday'> & {
  words: SunWords;
  touched: Pick<SunWords, 'title' | 'lines'> | null;
  room: SunRoom;
  style?: StyleProp<ViewStyle>;
  /** Where the action is, in these words. */
  onAction?: (e: LayoutChangeEvent) => void;
}) {
  const first = words.action?.kind === 'first' ? words.action.pages : null;
  const done = first != null && allFirstTomorrow(first, firstTomorrow ?? new Set());
  const side = room.fontScale > 1.2 || room.small ? 18 : 24;
  return (
    <View style={[styles.words, { paddingHorizontal: side }, style]}>
      {/* At rest it keeps its room while the lit one's words are over it, so nothing under them moves. */}
      <View
        style={touched ? styles.under : null}
        pointerEvents={touched ? 'none' : 'auto'}
        accessibilityElementsHidden={touched != null}
        importantForAccessibility={touched ? 'no-hide-descendants' : 'auto'}
        testID="sun-rest"
      >
        <Words words={words} size={room.title} testID="sun-words" />
        {words.action ? (
          <View style={styles.action} onLayout={onAction} testID="sun-action">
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
        <View style={[styles.over, { paddingHorizontal: side }]} pointerEvents="none">
          <Words words={touched} size={room.title} testID="sun-touched" />
        </View>
      ) : null}
    </View>
  );
}

export interface SunRoom {
  box: number;
  fontScale: number;
  small: boolean;
  title: number;
  /** From the bar at the top to the tab bar, and Revo's part of it. */
  height: number;
  revo: number;
}

/** The box's side on this screen: between the bar at the top and what is at the bottom (the tab bar, Revo's button). */
export function useSunRoom(action: boolean): SunRoom {
  const { width, height, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const revo = useRevoFootprint();
  const page = height - top - BAR - useTabBarFootprint();
  return {
    box: sunBox({ width, height: page - revo, fontScale, action }),
    fontScale,
    small: width < 400,
    // A name is one piece ("Al-Mumtahanah"): at 27 and the largest text it is wider than a zoomed SE.
    title: width >= 400 ? 30 : width >= 360 ? 27 : 24,
    height: page,
    revo,
  };
}

/** The solid pill (v2/PillButton's look), whose words go on to a second line where a small phone's text is large: never cut. */
export function Action({ label, onPress, side, testID }: { label: string; onPress: () => void; side: number; testID: string }) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.pill, { backgroundColor: palette.primary, paddingHorizontal: side }]}
      testID={testID}
    >
      <ChromeText style={[typeV2.button, styles.pillText, { color: palette.onPrimary }]}>{label}</ChromeText>
    </Tap>
  );
}

export function Words({ words, size, testID }: { words: Pick<SunWords, 'title' | 'lines'>; size: number; testID: string }) {
  const { palette } = useTheme();
  // Arabic's letters and marks are taller than a line of 1.2 (WORD-3).
  const arabic = currentLanguage() === 'ar';
  const tall = arabic ? 1.4 : 1.2;
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={spokenText([words.title, ...words.lines].join('. ').replace(/\.\./g, '.'))}
      testID={testID}
    >
      <ChromeText
        style={[
          styles.title,
          {
            color: palette.text,
            fontSize: size,
            lineHeight: Math.round(size * tall),
            letterSpacing: arabic ? 0 : -0.5,
          },
        ]}
      >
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

const styles = StyleSheet.create({
  words: { alignSelf: 'stretch' },
  under: { opacity: 0 },
  over: { position: 'absolute', top: 0, start: 0, end: 0 },
  title: { textAlign: 'center', fontWeight: '700' },
  line: { textAlign: 'center', fontSize: 17, lineHeight: 22 },
  lineFirst: { paddingTop: 3 },
  action: { paddingTop: 16, alignItems: 'center' },
  pill: {
    minHeight: 48,
    borderRadius: 24,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    maxWidth: '100%',
  },
  pillText: { textAlign: 'center' },
});
