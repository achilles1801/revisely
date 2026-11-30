// Memorization's page in Revisely Dev (MEM-14): where they left off, then one line from today backwards (lib/memorizing/timeline).
// Majd, Nov 30 2026: "a continuous timeline that's easy to distinguish the months/days on it and it visually shows those "breaks"".

import React, { useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber, t } from '../../i18n';
import { durationWords, gapDate, gapDates } from '../../lib/insightsGaps';
import { ayahsOnPage, pageOfAyah, type AyahKey } from '../../lib/ayahKeys';
import { monthsAtFirst, timelineMonths, type TimelineBlock, type TimelineDay, type TimelineItem, type TimelineSession } from '../../lib/memorizing/timeline';
import type { MemorizingKept } from '../../lib/memorizing/prefs';
import { dayOff, type MemorizingStreak } from '../../lib/memorizing/streak';
import { placeWords, streakWords } from '../../lib/memorizing/today';
import { firstWordsOfPage, spokenText } from '../../lib/passages';
import { monthName } from '../../lib/insightsView';
import { layoutV2, typeV2 } from '../../theme/v2';
import { FirstWords } from '../v2/FirstWords';
import { PillButton } from '../v2/PillButton';
import { Tap } from '../v2/Tap';
import { ChromeText, STACK_AT_SCALE } from './ChromeText';

const CELL = 26;
const CELL_MAX_SCALE = 1.25;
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
}) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_AT_SCALE;
  const kept = goal?.kept;
  const months = useMemo(() => timelineMonths(items, today, sessions, kept ? (day) => dayOff(kept, day) : undefined), [items, today, sessions, kept]);
  const [more, setMore] = useState(0);
  const shown = months.slice(0, monthsAtFirst(months) + more);
  const next = months[shown.length];
  if (months.length === 0) return null;

  const page = leftOff != null ? pageOfAyah(leftOff) : null;
  const atTop = page != null && ayahsOnPage(page)[0] === leftOff;
  const place = leftOff != null ? placeWords(leftOff) : null;
  const button = page != null ? <PillButton title={t('activity.memorizing.pickUp')} onPress={() => onOpenPage(page)} accessibilityLabel={t('activity.memorizing.pickUpLabel', { place: spokenText(place ?? '') })} testID="memorizing-pick-up" /> : null;

  const block = (b: TimelineBlock) => {
    if (b.kind === 'today')
      return (
        <View key={b.key} style={styles.block} testID="memorizing-today">
          <View style={[styles.todayMark, { borderColor: palette.accentText }]} />
          <ChromeText style={[typeV2.name, { color: palette.accentText }]}>{t('activity.memorizing.today')}</ChromeText>
          {b.last ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.last', { day: gapDate(b.last, 'long') })}</ChromeText> : null}
        </View>
      );
    if (b.kind === 'break')
      return (
        <View key={b.key} style={[styles.block, styles.breakBlock, { minHeight: Math.min(BREAK_MAX, 30 + b.days * 7) }]} accessible testID={`memorizing-break-${b.first}`}>
          <View style={[styles.breakRail, { borderColor: palette.secondary }]} />
          <ChromeText style={[typeV2.name, { color: palette.secondary }]}>{dates(b.first, b.last)}</ChromeText>
          <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.none', { time: durationWords(b.days) })}</ChromeText>
        </View>
      );
    const size = CELL * Math.min(fontScale, CELL_MAX_SCALE);
    const cellStyle = (d: TimelineDay) =>
      d.state === 'marked' ? { backgroundColor: palette.done } : d.state === 'worked' ? [styles.cellWorked, { borderColor: palette.done }] : null;
    return (
      <View key={b.key} style={styles.block} testID={`memorizing-stretch-${b.first}`}>
        <View style={[styles.bar, b.pages > 0 ? { backgroundColor: palette.done } : [styles.barWorked, { borderColor: palette.done }]]} testID={`memorizing-bar-${b.first}`} />
        <ChromeText style={[typeV2.barTitle, { color: palette.text }]}>{b.label ?? t('activity.memorizing.workedOn')}</ChromeText>
        <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{dates(b.first, b.last)}</ChromeText>
        {b.pages > 0 ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.pages', { count: b.pages, n: formatNumber(b.pages) })}</ChromeText> : null}
        {b.worked > 0 ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.daysWorked', { count: b.worked, n: formatNumber(b.worked) })}</ChromeText> : null}
        {b.off > 0 ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.daysOff', { count: b.off, n: formatNumber(b.off) })}</ChromeText> : null}
        <View style={styles.cells}>
          {b.days.map((d) => (
            <Tap
              key={d.day}
              onPress={() => onOpenDay?.(d.day)}
              disabled={(d.state !== 'marked' && d.state !== 'worked') || !onOpenDay}
              hitSlop={{ top: 9, bottom: 9, left: 2, right: 2 }}
              accessibilityRole={d.state === 'marked' || d.state === 'worked' ? 'button' : undefined}
              accessibilityLabel={t(`activity.memorizing.${dayLabel[d.state]}`, { day: gapDate(d.day, 'long') })}
              style={[styles.cell, { width: size, height: size, borderRadius: size / 2 }, cellStyle(d)]}
              testID={`memorizing-day-${d.day}`}
            >
              <ChromeText
                style={[typeV2.meta, (d.state === 'marked' || d.state === 'worked') && styles.markedNumber, { color: d.state === 'marked' ? palette.onDone : d.state === 'worked' ? palette.text : palette.secondary }]}
                maxFontSizeMultiplier={CELL_MAX_SCALE}
              >
                {formatNumber(Number(d.day.slice(8)))}
              </ChromeText>
            </Tap>
          ))}
        </View>
      </View>
    );
  };

  return (
    <View testID="memorizing-timeline">
      {place != null ? (
        <View style={[styles.place, { backgroundColor: palette.fill }]} testID="memorizing-place">
          <View style={styles.flex}>
            <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.leftOff')}</ChromeText>
            <ChromeText style={[typeV2.sheetTitle, { color: palette.text }]}>{place}</ChromeText>
            {atTop && page != null ? <FirstWords words={firstWordsOfPage(page)} /> : null}
            {stacked ? <View style={styles.under}>{button}</View> : null}
          </View>
          {stacked ? null : button}
        </View>
      ) : null}
      {goal && goal.streak.longest > 0 ? <StreakLine {...goal} /> : null}
      {shown.map((m) => (
        <View key={m.month} testID={`memorizing-month-${m.month}`}>
          <View style={styles.monthHead}>
            <ChromeText style={[typeV2.title, { color: palette.text }]} accessibilityRole="header">
              {monthName(m.month)}
            </ChromeText>
            {m.pages > 0 ? <ChromeText style={[typeV2.meta, { color: palette.secondary }]}>{t('activity.memorizing.pages', { count: m.pages, n: formatNumber(m.pages) })}</ChromeText> : null}
          </View>
          {m.blocks.map(block)}
        </View>
      ))}
      {next ? (
        <Tap onPress={() => setMore((n) => n + 1)} accessibilityRole="button" style={styles.show} testID="memorizing-show-earlier">
          <ChromeText style={[typeV2.name, { color: palette.link }]}>{t('activity.memorizing.show', { month: monthName(next.month) })}</ChromeText>
          <Ionicons name="chevron-down" size={15} color={palette.link} />
        </Tap>
      ) : null}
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
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  streak: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 2, marginTop: 12 },
  streakNow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  under: { marginTop: 12, alignItems: 'flex-start' },
  monthHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, marginTop: layoutV2.gutter, marginBottom: 4 },
  block: { paddingVertical: 8, paddingStart: 34, gap: 1 },
  breakBlock: { justifyContent: 'center' },
  bar: { position: 'absolute', start: 8, top: 10, bottom: 8, width: 10, borderRadius: 5 },
  barWorked: { borderWidth: 2 },
  breakRail: { position: 'absolute', start: 12, top: 2, bottom: 2, width: 0, borderStartWidth: 2, borderStyle: 'dotted' },
  todayMark: { position: 'absolute', start: 6, top: 11, width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 8 },
  cell: { alignItems: 'center', justifyContent: 'center' },
  cellWorked: { borderWidth: 2 },
  markedNumber: { fontWeight: '600' },
  show: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44 },
});
