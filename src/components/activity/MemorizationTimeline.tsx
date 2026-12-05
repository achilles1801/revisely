// Memorization's page in Revisely Dev (MEM-14): where they left off, then one line from today backwards (lib/memorizing/timeline).
// Majd, Nov 30 2026: "a continuous timeline that's easy to distinguish the months/days on it and it visually shows those "breaks"".
// Dec 5 2026: "id wanna know how much i memorized in those days ie i did 4 ayahs yesterday and today i did 1 ayah so far": a stretch is
// its surah and how much, then a row for each day with how much that day; the streak and when they last memorized stand with where
// they left off, above the months.

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { formatDate, formatNumber, t } from '../../i18n';
import { durationWords, gapDate, gapDates } from '../../lib/insightsGaps';
import { amountWords } from '../../lib/memorizing/goal';
import { shareTenths } from '../../lib/memorizedAyahs';
import { previousIsoDay } from '../../lib/streak';
import { ayahsOnPage, pageOfAyah, type AyahKey } from '../../lib/ayahKeys';
import { firstDayOf, monthsAtFirst, timelineMonths, type TimelineBlock, type TimelineItem, type TimelineSession } from '../../lib/memorizing/timeline';
import type { MemorizingKept } from '../../lib/memorizing/prefs';
import { dayOff, type MemorizingStreak } from '../../lib/memorizing/streak';
import { placeWords, streakWords } from '../../lib/memorizing/today';
import { firstWordsOfPage, spokenText } from '../../lib/passages';
import { monthName } from '../../lib/insightsView';
import { threadParts, THREAD_WIDTH, type ThreadBlock } from '../../lib/memorizing/thread';
import type { EarlierMemorizing } from '../../hooks/useEarlierMemorizing';
import { DottedRing } from '../memorizing/DottedRing';
import { MemorizingThread } from './MemorizingThread';
import { typeV2 } from '../../theme/v2';
import { FirstWords } from '../v2/FirstWords';
import { PillButton } from '../v2/PillButton';
import { Tap } from '../v2/Tap';
import { ChromeText, STACK_AT_SCALE } from './ChromeText';

/** A month by its name, with its year when that isn't this one: "November", "March 2025". */
const monthWords = (month: string, today: string): string =>
  month.slice(0, 4) === today.slice(0, 4) ? monthName(month) : formatDate(new Date(`${month}-01T00:00:00Z`), { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A day of another year has it: "20 March 2025". */
const dayWords = (day: string, today: string): string =>
  day.slice(0, 4) === today.slice(0, 4) ? gapDate(day, 'long') : formatDate(new Date(`${day}T00:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }, 'en-GB');

/** How much, in words: ayahs under a page's worth, else pages to a tenth (MEM-2). */
const amountOf = (ayahs: number, share: number): string =>
  share < 1 ? amountWords({ kind: 'ayahs', n: ayahs }) : amountWords({ kind: 'pages', n: shareTenths(share) });
/** A break's line: longer for a longer break, up to this. */
const BREAK_MAX = 170;
const NO_SESSIONS: readonly TimelineSession[] = [];
const dayLabel = { marked: 'dayMarked', worked: 'dayWorked', off: 'dayOff', empty: 'dayEmpty' } as const;
const dates = (first: string, last: string) => (first === last ? gapDate(first, 'long') : gapDates({ first, last, open: false, atLeast: false }, 'long'));

export function MemorizationTimeline({
  items,
  sessions = NO_SESSIONS,
  goal,
  today,
  leftOff,
  onOpenPage,
  onOpenDay,
  earlier,
}: {
  items: readonly TimelineItem[];
  /** The memorizing sessions: the days worked on with nothing marked (MEM-19). */
  sessions?: readonly TimelineSession[];
  /** With a goal: its streak, and what held each day (MEM-18). */
  goal?: { kept: MemorizingKept; streak: MemorizingStreak; onBreak: boolean } | null;
  today: string;
  /** The first ayah to go (lib/memorizedPick leftOffAyah); null with the whole Qur'an memorized. */
  leftOff: AyahKey | null;
  onOpenPage: (page: number) => void;
  onOpenDay?: (day: string) => void;
  /** What is older than the items here (useEarlierMemorizing); without it, what is here is all there is. */
  earlier?: EarlierMemorizing;
}) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_AT_SCALE;
  const kept = goal?.kept;
  const months = useMemo(() => timelineMonths(items, today, sessions, kept ? (day) => dayOff(kept, day) : undefined), [items, today, sessions, kept]);
  const [more, setMore] = useState(0);
  // Where each block was laid out: the line is drawn through them (lib/memorizing/thread).
  const [laid, setLaid] = useState<Record<string, { y: number; height: number }>>({});
  const [tall, setTall] = useState(0);
  const shown = months.slice(0, monthsAtFirst(months) + more);
  const next = months[shown.length];
  /** What is at the foot of what shows: a month to show, how it began, or not known yet. */
  const older = earlier?.next;
  const foot = next ? next.month : !earlier ? 'start' : older === undefined ? 'unknown' : older ? older.slice(0, 7) : 'start';
  const needsOlder = !next && earlier != null && older === undefined;
  const look = earlier?.look;
  useEffect(() => {
    if (needsOlder) look?.();
  }, [needsOlder, look]);
  // Nothing by day, nor older than what is here.
  if (months.length === 0 && !older) return null;
  const first = firstDayOf(months);

  const page = leftOff != null ? pageOfAyah(leftOff) : null;
  const atTop = page != null && ayahsOnPage(page)[0] === leftOff;
  const place = leftOff != null ? placeWords(leftOff) : null;
  const button = page != null ? <PillButton title={t('activity.memorizing.pickUp')} onPress={() => onOpenPage(page)} accessibilityLabel={t('activity.memorizing.pickUpLabel', { place: spokenText(place ?? '') })} testID="memorizing-pick-up" /> : null;

  const place_ = (key: string) => (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    setLaid((was) => (was[key]?.y === y && was[key]?.height === height ? was : { ...was, [key]: { y, height } }));
  };
  const drawn: { key: string; kind: ThreadBlock['kind'] }[] = [
    { key: 'end', kind: 'end' },
    ...shown.flatMap((m) => m.blocks.flatMap((b): { key: string; kind: ThreadBlock['kind'] }[] => (b.kind === 'today' ? [] : [{ key: b.key, kind: b.kind === 'break' ? 'break' : b.pages > 0 ? 'stretch' : 'worked' }]))),
    { key: 'foot', kind: foot === 'start' ? 'start' : 'more' },
  ];
  const parts = drawn.every((b) => laid[b.key]) ? threadParts(drawn.map((b) => ({ ...b, ...laid[b.key] }))) : [];
  // Today, when nothing is marked or worked on yet: said at the living end.
  const todays = months[0]?.blocks.find((b) => b.kind === 'today');

  const block = (b: TimelineBlock) => {
    if (b.kind === 'today') return null;
    if (b.kind === 'break')
      return (
        <View key={b.key} onLayout={place_(b.key)} style={[styles.block, styles.breakBlock, { minHeight: Math.min(BREAK_MAX, 30 + b.days * 7) }]} accessible testID={`memorizing-break-${b.first}`}>
          <ChromeText style={[typeV2.name, { color: palette.secondary }]}>{dates(b.first, b.last)}</ChromeText>
          <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.none', { time: durationWords(b.days) })}</ChromeText>
        </View>
      );
    const ayahs = b.days.reduce((n, d) => n + (d.ayahs ?? 0), 0);
    const share = b.days.reduce((n, d) => n + (d.share ?? 0), 0);
    const yesterday = previousIsoDay(today);
    const dayName = (day: string): string => (day === today ? t('common.today') : day === yesterday ? t('common.yesterday') : dayWords(day, today));
    return (
      <View key={b.key} onLayout={place_(b.key)} style={styles.block} testID={`memorizing-stretch-${b.first}`}>
        {/* Its surah, and how much in all. */}
        <View style={styles.stretchHead}>
          <ChromeText style={[typeV2.barTitle, styles.shrink, { color: palette.text }]}>{b.label ?? t('activity.memorizing.workedOn')}</ChromeText>
          {ayahs > 0 ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{amountOf(ayahs, share)}</ChromeText> : null}
        </View>
        {/* A row for each day, newest first: the day, and how much that day ("1 ayah so far" today). */}
        {[...b.days]
          .reverse()
          .filter((d) => d.state !== 'empty')
          .map((d) => {
            const amount =
              d.state === 'marked'
                ? d.day === today
                  ? t('activity.memorizing.soFar', { amount: amountOf(d.ayahs ?? 0, d.share ?? 0) })
                  : amountOf(d.ayahs ?? 0, d.share ?? 0)
                : d.state === 'worked'
                  ? t('activity.memorizing.workedOn')
                  : t('activity.memorizing.offDay');
            const opens = (d.state === 'marked' || d.state === 'worked') && !!onOpenDay;
            return (
              <Tap
                key={d.day}
                onPress={() => onOpenDay?.(d.day)}
                disabled={!opens}
                accessibilityRole={opens ? 'button' : undefined}
                accessibilityLabel={
                  d.state === 'marked'
                    ? t('activity.memorizing.dayMarkedHow', { day: gapDate(d.day, 'long'), amount: amountOf(d.ayahs ?? 0, d.share ?? 0) })
                    : t(`activity.memorizing.${dayLabel[d.state]}`, { day: gapDate(d.day, 'long') })
                }
                style={styles.dayRow}
                testID={`memorizing-day-${d.day}`}
              >
                <View style={[styles.dot, d.state === 'marked' ? { backgroundColor: palette.done } : null]}>
                  {d.state === 'worked' ? <DottedRing size={10} color={palette.done} testID={`memorizing-dots-${d.day}`} /> : null}
                </View>
                <ChromeText style={[typeV2.name, styles.shrink, { color: d.state === 'off' ? palette.secondary : palette.text }]}>{dayName(d.day)}</ChromeText>
                <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{amount}</ChromeText>
              </Tap>
            );
          })}
      </View>
    );
  };

  return (
    <View testID="memorizing-timeline" onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
      <MemorizingThread parts={parts} height={tall} />
      {/* Its living end: where they are, and the one thing to do there. With the whole Qur'an memorized there is no place, only today. */}
      <View style={styles.end} onLayout={place_('end')} testID={place != null ? 'memorizing-place' : 'memorizing-end'}>
        <View style={styles.flex}>
          {place != null ? (
            <>
              <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.leftOff')}</ChromeText>
              <ChromeText style={[typeV2.sheetTitle, { color: palette.text }]}>{place}</ChromeText>
              {atTop && page != null ? <FirstWords words={firstWordsOfPage(page)} /> : null}
            </>
          ) : (
            <ChromeText style={[typeV2.name, { color: palette.accentText }]}>{t('activity.memorizing.today')}</ChromeText>
          )}
          {/* The header's facts, together: when they last memorized and the streak (Majd, Dec 5 2026: "it feels like streak is in a
              weird place"). */}
          {(todays?.kind === 'today' && todays.last) || (goal && goal.streak.longest > 0) ? (
            <View style={styles.headFacts}>
              {goal && goal.streak.longest > 0 ? <StreakLine {...goal} /> : null}
              {todays?.kind === 'today' && todays.last ? (
                <ChromeText style={[typeV2.meta, { color: palette.secondary }]} testID="memorizing-last">
                  {t('activity.memorizing.last', { day: gapDate(todays.last, 'long') })}
                </ChromeText>
              ) : null}
            </View>
          ) : null}
          {stacked && button ? <View style={styles.under}>{button}</View> : null}
        </View>
        {stacked ? null : button}
      </View>
      {shown.map((m) => [
        <View key={m.month} style={styles.monthHead} testID={`memorizing-month-${m.month}`}>
          <ChromeText style={[typeV2.title, { color: palette.text }]} accessibilityRole="header">
            {monthWords(m.month, today)}
          </ChromeText>
          {m.pages > 0 ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.pages', { count: m.pages, n: formatNumber(m.pages) })}</ChromeText> : null}
        </View>,
        ...m.blocks.map(block),
      ])}
      <View style={styles.foot} onLayout={place_('foot')}>
        {foot === 'start' ? (
          <ChromeText style={[typeV2.meta, { color: palette.secondary }]} testID="memorizing-start">
            {t('activity.memorizing.began', { day: dayWords(first, today) })}
          </ChromeText>
        ) : foot !== 'unknown' ? (
          <Tap
            onPress={() => {
              // The month it names shows as it comes, read first when it isn't here.
              if (!next) earlier?.load();
              setMore((n) => n + 1);
            }}
            disabled={earlier?.loading && !next} accessibilityRole="button" style={styles.show} testID="memorizing-show-earlier">
            <ChromeText style={[typeV2.name, styles.shrink, { color: palette.link }]}>{t('activity.memorizing.show', { month: monthWords(foot, today) })}</ChromeText>
            <Ionicons name="chevron-down" size={15} color={palette.link} />
          </Tap>
        ) : null}
      </View>
    </View>
  );
}

/** The streak under the place (MEM-18): "6 days in a row", and the longest; ended, "Starts again today". */
function StreakLine({ streak, onBreak }: { streak: MemorizingStreak; onBreak: boolean }) {
  const { palette } = useTheme();
  const inARow = streakWords(streak, onBreak) ?? (streak.days === 1 ? t('home.memorizing.inARow', { count: 1, n: formatNumber(1) }) : null);
  const words = onBreak
    ? inARow
      ? t('home.memorizing.withStreak', { said: t('home.memorizing.onBreak'), streak: inARow })
      : t('home.memorizing.onBreak')
    : (inARow ?? t('activity.memorizing.streak.again'));
  return (
    <View style={styles.streak} testID="memorizing-streak">
      <View style={styles.streakNow}>
        <Ionicons name="flame-outline" size={18} color={streak.days > 0 ? palette.accentText : palette.secondary} />
        <ChromeText style={[typeV2.name, styles.shrink, { color: palette.text }]}>{words}</ChromeText>
      </View>
      {streak.longest > 1 ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.streak.longest', { count: streak.longest, n: formatNumber(streak.longest) })}</ChromeText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // The words stand beside the line's column, all of them from the same edge.
  end: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingStart: THREAD_WIDTH + 8, paddingBottom: 10, minHeight: 40 },
  streak: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 2 },
  headFacts: { marginTop: 8, gap: 4 },
  stretchHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  dot: { width: 10, height: 10, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  streakNow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  under: { marginTop: 10, alignItems: 'flex-start' },
  monthHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, paddingStart: THREAD_WIDTH + 8, marginTop: 14, marginBottom: 2 },
  block: { paddingVertical: 8, paddingStart: THREAD_WIDTH + 8, gap: 1 },
  breakBlock: { justifyContent: 'center' },
  foot: { paddingStart: THREAD_WIDTH + 8, minHeight: 44, justifyContent: 'center' },
  show: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
});
