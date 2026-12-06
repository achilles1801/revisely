// Memorization, version B (MEM-20; Revisely Dev, behind Settings › Testing). Majd's layout (Dec 5 2026, the week bars: "the weeks
// should be swipable and subsequently updating some section that acc gives some more detail ... i shouldn't open it and feel like
// there's 100 different compartments"), drawn from the app's own parts after his Dec 6 "doesn't match the rest of revisely at all":
// Home's memorize card (the surah, how far, Continue), one card of week bars that swipe as Activity's week does (useWeekSwipe) with the
// chart Memorization already draws (TapChart, the ring's colours) and one line under it that a tapped day changes, and at the foot the
// pages, the seals Your surahs draws and ✎. A run of weeks with nothing is one page that says so (lib/memorizing/weeks).

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useSurahSets } from '../../hooks/useSurahSets';
import { between } from '../../i18n/between';
import { forwardIcon } from '../../i18n/direction';
import { formatDate, formatNumber, t, weekdayLetters } from '../../i18n';
import { durationWords, gapDates } from '../../lib/insightsGaps';
import { memorizedAyahs, shareTenths } from '../../lib/memorizedAyahs';
import { amountWords } from '../../lib/memorizing/goal';
import { dayValue, memorizingWeeks, weekUnit, type WeekDay, type WeekPage } from '../../lib/memorizing/weeks';
import type { MemorizingStreak } from '../../lib/memorizing/streak';
import { describeAyahs, spokenText, surahName } from '../../lib/passages';
import { pageOfAyah } from '../../lib/ayahKeys';
import { firstOpenAyah } from '../../lib/surahSets/start';
import { previousIsoDay } from '../../lib/streak';
import { weekNames } from '../../lib/weekPanel';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { typeV2 } from '../../theme/v2';
import { ActiveSurahLine, ChooseSurahLink } from '../memorizing/HomeMemorizing';
import { pagesProgress } from '../surahSets/SurahCard';
import { Seal } from '../surahSets/Seal';
import { IconButton } from '../v2/TopBar';
import { Tap } from '../v2/Tap';
import { ChromeText, STACK_AT_SCALE } from './ChromeText';
import { FittingLine } from './FittingLine';
import { TapChart } from './TapChart';
import { useWeekSwipe, weeksDrawn } from './useWeekSwipe';

/** The card's corner and padding: Home's memorize card's (HomeMemorizing ActiveSurahLine). */
const CORNER = 14;
const PAD = 14;
/** The chart's height, and a bar's widest. */
const CHART = 120;
const BAR = 28;
/** The most dots under the weeks: past it they stand for where you are among them. */
const DOTS = 7;

/** How much, in words: ayahs under a page's worth, else pages to a tenth (MEM-2), as the timeline says it. */
const amountOf = (ayahs: number, share: number): string =>
  share < 1 ? amountWords({ kind: 'ayahs', n: ayahs }) : amountWords({ kind: 'pages', n: shareTenths(share) });

/** E2E builds trace the page's life, its picks and its weeks landed (flow 34); every other build drops this (the variable is inlined). */
function trace(what: string): void {
  // eslint-disable-next-line no-console
  if (process.env.EXPO_PUBLIC_E2E === '1') console.log(`[e2e] weeks ${what}`);
}

/** "Thu 3 Dec"; Today, Yesterday. */
function dayShort(day: string, today: string): string {
  if (day === today) return t('common.today');
  if (day === previousIsoDay(today)) return t('common.yesterday');
  return formatDate(new Date(`${day}T00:00:00Z`), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }, 'en-GB');
}

/** The surahs of a week, in words: "Al-Isra", "Maryam and Ta-Ha", "Maryam and 2 more". */
function surahsWords(surahs: readonly number[]): string {
  if (surahs.length === 0) return '';
  if (surahs.length === 1) return surahName(surahs[0]);
  if (surahs.length === 2) return t('activity.memorizing.weeks.two', { a: surahName(surahs[0]), b: surahName(surahs[1]) });
  return t('activity.memorizing.weeks.more', { a: surahName(surahs[0]), count: surahs.length - 1, n: formatNumber(surahs.length - 1) });
}

/** A day in one line: its date, how much, and where (MEM-20). */
export function dayLine(d: WeekDay, today: string): string {
  const when = dayShort(d.day, today);
  if (d.ayahs.length > 0) {
    const amount = amountOf(d.ayahs.length, d.share);
    return [when, d.day === today ? t('activity.memorizing.soFar', { amount }) : amount, describeAyahs(d.ayahs, { max: 2 })].join(between());
  }
  return [when, d.worked ? t('activity.memorizing.workedOn') : t('activity.memorizing.weeks.nothingDay')].join(between());
}

/** A week in one line, before a day is tapped: its surahs and the days with something memorized. */
export function weekLine(page: Extract<WeekPage, { kind: 'week' }>): string {
  if (page.marked === 0) return page.back === 0 ? t('activity.memorizing.weeks.nothingYet') : t('activity.memorizing.weeks.nothingWeek');
  return [surahsWords(page.surahs), t('activity.memorizing.weeks.days', { count: page.marked, n: formatNumber(page.marked) })].join(between());
}

export function MemorizationWeeks({
  items,
  sessions,
  today,
  goal,
  pages,
  share,
  onEditMemorized,
  onOpenDay,
}: {
  items: readonly { day: string; pages: readonly number[]; verses?: readonly number[] | null }[];
  sessions?: readonly { day: string }[];
  today: string;
  /** With a goal: its streak (MEM-18), by this week's name. */
  goal?: { streak: MemorizingStreak } | null;
  /** The pages memorized (a part of a page by its share) and their share of the Qur'an ("17%"). */
  pages: number;
  share: string | null;
  onEditMemorized?: () => void;
  onOpenDay?: (day: string) => void;
}) {
  const { palette } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { width: window, fontScale } = useWindowDimensions();
  // Large text: the figure on a line of its own, the seals and ✎ under it (an SE at the largest size cut the share to "17…").
  const stacked = fontScale >= STACK_AT_SCALE;
  const weeks = useMemo(() => memorizingWeeks(items, today, sessions), [items, today, sessions]);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  // Each page is the card's width inside its padding; until it is measured, the screen's less the page's and the card's.
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? window - 32 - 2 * PAD;
  const back = Math.min(at, weeks.length - 1);
  const most = weeks.length - 1;
  const land = (b: number) => {
    trace(`land ${b}`);
    setAt(b);
    setPicked(null);
  };
  useEffect(() => {
    trace('mount');
    return () => trace('unmount');
  }, []);
  const { pan, position, dir } = useWeekSwipe({ back, most, width, onLand: land });
  const drawn = weeksDrawn(back, most);
  const first = drawn[0];
  const rowBox = { width: drawn.length * width, marginStart: -first * width };
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -dir * position.value * width }] }));
  const page = weeks[back];
  const [a, b] = palette.ring;

  const head = (() => {
    if (page.kind === 'break') return { lines: [gapDates({ first: page.first, last: page.last, open: false, atLeast: false }, 'long')], right: null };
    const amount = page.ayahs > 0 ? amountOf(page.ayahs, page.share) : null;
    const streak = page.back === 0 && goal && goal.streak.days > 0 ? goal.streak.days : null;
    return {
      lines: weekNames(today, page.back),
      right:
        amount || streak ? (
          <View style={styles.headRight} testID="weeks-head-right">
            {amount ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={1} testID="weeks-amount">{amount}</ChromeText> : null}
            {amount && streak ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{between().trim()}</ChromeText> : null}
            {streak ? (
              <View style={styles.streak} accessible accessibilityLabel={t('activity.memorizing.weeks.streak', { count: streak, n: formatNumber(streak) })} testID="weeks-streak">
                <Ionicons name="flame-outline" size={15} color={palette.accentText} />
                <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{formatNumber(streak)}</ChromeText>
              </View>
            ) : null}
          </View>
        ) : null,
    };
  })();

  const pickedDay = page.kind === 'week' && picked ? page.days.find((d) => d.day === picked) ?? null : null;
  const line = page.kind === 'break' ? null : pickedDay ? dayLine(pickedDay, today) : weekLine(page);
  const opens = !!pickedDay && (pickedDay.ayahs.length > 0 || pickedDay.worked) && !!onOpenDay;

  const weekChart = (w: Extract<WeekPage, { kind: 'week' }>, shown: boolean) => {
    const unit = weekUnit(w.days);
    const letters = weekdayLetters();
    return (
      <TapChart
        bars={w.days.map((d, i) => {
          const v = dayValue(d, unit);
          return {
            key: d.day,
            value: v,
            valueText: v > 0 ? formatNumber(v) : undefined,
            label: `${letters[i]} ${formatNumber(Number(d.day.slice(8)))}`,
            spoken: spokenText(dayLine(d, today)),
          };
        })}
        picked={shown ? picked : null}
        // A day still to come has nothing to say.
        onPick={(key) => {
          trace(`pick ${key}`);
          if (key == null || key <= today) setPicked(key);
        }}
        colours={[a]}
        gradient={[a, b]}
        max={unit === 'pages' ? 1 : 3}
        height={CHART}
        maxBar={BAR}
        minSlots={7}
        testID={shown ? 'weeks-chart' : `weeks-chart-${w.days[0].day}`}
        barTestID={(key) => `weeks-bar-${key}`}
      />
    );
  };

  const breakBox = (g: Extract<WeekPage, { kind: 'break' }>) => (
    <View style={[styles.breakBox, { borderColor: palette.outline, minHeight: CHART + 21 }]} accessible testID={`weeks-break-${g.first}`}>
      <ChromeText style={[typeV2.name, { color: palette.text }]}>{t('activity.memorizing.weeks.none')}</ChromeText>
      <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{durationWords(g.days)}</ChromeText>
    </View>
  );

  const surahSets = useSurahSets();
  const { pages: userPages } = useApp();
  const cur = surahSets.on ? surahSets.model.current : null;
  const progress = cur ? pagesProgress(cur.memorized, cur.pages) : null;
  const dots = weeks.length > 1 ? Math.min(DOTS, weeks.length) : 0;
  // Past DOTS weeks the lit dot stands for where you are among them, the first and last for the ends.
  const lit = weeks.length <= DOTS ? back : back === 0 ? 0 : back === most ? DOTS - 1 : Math.max(1, Math.min(DOTS - 2, Math.round((back / most) * (DOTS - 1))));

  return (
    <View testID="memorization-weeks">
      {/* The surah being memorized: Home's card, its name opening Your surahs, Continue the memorizing page where he stopped. */}
      {cur && progress ? (
        <ActiveSurahLine
          style={styles.firstCard}
          active={{
            name: surahName(cur.surah),
            progress: t('surahSets.card.ofPages', { count: progress.count, done: progress.done, total: progress.total }),
            fraction: progress.fraction,
            onOpen: () => navigation.navigate('SurahSets'),
            onContinue: () =>
              navigation.navigate('QuranReader', { pageNumber: pageOfAyah(firstOpenAyah(cur.surah, new Set(memorizedAyahs(userPages)))), memorizing: true }),
          }}
        />
      ) : surahSets.on ? (
        <ChooseSurahLink onPress={() => navigation.navigate('SurahSets', { choose: true })} />
      ) : null}

      <View style={[styles.card, { backgroundColor: palette.fill }]} testID="weeks-card">
        <View style={styles.head}>
          <FittingLine
            lines={head.lines}
            color={palette.text}
            style={styles.title}
            containerStyle={styles.grow}
            accessibilityRole="header"
            accessibilityActions={[
              ...(back < most ? [{ name: 'decrement', label: t('activity.calendar.previousWeek') }] : []),
              ...(back > 0 ? [{ name: 'increment', label: t('activity.calendar.nextWeek') }] : []),
            ]}
            onAccessibilityAction={(e) => land(e.nativeEvent.actionName === 'decrement' ? Math.min(most, back + 1) : Math.max(0, back - 1))}
            testID="weeks-title"
          />
          {head.right}
        </View>
        <GestureDetector gesture={pan}>
          <View style={styles.window} onLayout={(e) => setMeasured(e.nativeEvent.layout.width)} testID="weeks-window">
            <Animated.View style={[rowBox, row]}>
              {drawn.map((i) => {
                const w = weeks[i];
                const shown = i === back;
                return (
                  <View
                    key={w.kind === 'week' ? `w${w.back}` : `b${w.first}`}
                    style={[{ width }, shown ? { marginStart: (first - i) * width } : [styles.beside, { start: (first - i) * width }]]}
                    accessibilityElementsHidden={!shown}
                    importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
                  >
                    {w.kind === 'week' ? weekChart(w, shown) : breakBox(w)}
                  </View>
                );
              })}
            </Animated.View>
          </View>
        </GestureDetector>
        {dots > 0 ? (
          <View style={styles.dots} accessible={false} testID="weeks-dots">
            {Array.from({ length: dots }, (_, i) => (
              <View key={i} style={[styles.dot, i === lit ? [styles.dotOn, { backgroundColor: palette.text }] : { backgroundColor: palette.track }]} />
            ))}
          </View>
        ) : null}
        {line != null ? (
          <Tap
            onPress={() => pickedDay && onOpenDay?.(pickedDay.day)}
            disabled={!opens}
            accessibilityRole={opens ? 'button' : 'text'}
            accessibilityHint={opens ? t('activity.insights.opensDay') : undefined}
            style={[styles.line, { borderTopColor: palette.separator }]}
            testID="weeks-line"
          >
            <ChromeText style={[typeV2.name, styles.grow, { color: palette.text }]} testID="weeks-line-text">
              {line}
            </ChromeText>
            {opens ? <Ionicons name={forwardIcon()} size={16} color={palette.secondary} /> : null}
          </Tap>
        ) : null}
      </View>

      {/* The foot: what is memorized in all, the seals (Your surahs' own, each opening Your seals) and ✎. */}
      <View style={[styles.foot, stacked && styles.footStacked]} testID="weeks-foot">
        <View style={[styles.figure, stacked && styles.figureStacked]} accessible testID="weeks-figure">
          <ChromeText style={[styles.big, { color: palette.text }]} numberOfLines={1}>
            {formatNumber(pages)}
          </ChromeText>
          <ChromeText style={[typeV2.body, styles.shrink, { color: palette.secondary }]} numberOfLines={stacked ? undefined : 1}>
            {[t('activity.insights.pagesWord', { count: pages }), share].filter(Boolean).join(between())}
          </ChromeText>
        </View>
        <View style={styles.footEnd}>
          {surahSets.on && surahSets.model.sealed.length > 0 ? (
            <Tap
              onPress={() => navigation.navigate('SurahSets', { view: 'seals' })}
              accessibilityRole="button"
              accessibilityLabel={t('surahSets.row.a11ySeals', { count: surahSets.model.sealed.length })}
              style={styles.seals}
              testID="weeks-seals"
            >
              {surahSets.model.sealed.slice(0, 5).map((j) => (
                <Seal key={j} juz={j} size={28} state="gold" />
              ))}
            </Tap>
          ) : null}
          {onEditMemorized ? <IconButton icon="create-outline" onPress={onEditMemorized} label={t('activity.insights.editMemorized')} testID="weeks-edit" /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  firstCard: { marginTop: 0 },
  card: { borderRadius: CORNER, padding: PAD, marginTop: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 30, marginBottom: 6 },
  title: { fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: -0.4 },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  window: { overflow: 'hidden' },
  beside: { position: 'absolute', top: 0, bottom: 0 },
  breakBox: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingTop: 10 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 16 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  footStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 4 },
  figure: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  figureStacked: { flex: 0, flexWrap: 'wrap' },
  footEnd: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  big: { fontSize: 28, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  seals: { flexDirection: 'row', gap: 4, minHeight: 44, alignItems: 'center' },
});
