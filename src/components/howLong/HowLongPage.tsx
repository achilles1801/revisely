// The two pages of how long things take (ACT-51, ACT-52, Revisely Dev): the figures first and large, the drawing of the one picked,
// and one line. `RingsPage` is Consistency and Pace as one; `HourPage` is today.

import React, { useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import { hourDrawing, type HourInput } from '../../lib/howLong/hour';
import { dayTimes, goalMinutes, TIME_KINDS, usuals, type DayTime, type TimeKind, type TimeSources, type Usual } from '../../lib/howLong/times';
import { dayLine, dayWords, figures, notYet, timeWords, todayLine, type Figure } from '../../lib/howLong/words';
import type { MemorizingGoal } from '../../lib/memorizing/goal';
import { layoutV2, typeV2 } from '../../theme/v2';
import { ChromeText } from '../activity/ChromeText';
import { clockSize } from './Clock';
import { Figures } from './Figures';
import { Hour } from './Hour';
import { Rings } from './Rings';

export interface HowLongPageData {
  sources: TimeSources;
  today: string;
  /** The first day that counts (ACT-31). */
  from: string | null;
  goal: MemorizingGoal | null;
  /** Time is counted, by itself or as the store app does (SET-9); false: only the timer counts. */
  counted?: boolean;
}

/** The figures, which is picked, and what it is drawn from. The first there is, until another is picked or it goes. */
export function useHowLong({ sources, today, from, goal, counted = true }: HowLongPageData): { days: DayTime[]; known: Record<TimeKind, Usual>; shown: Figure[]; kind: TimeKind; pick: (k: TimeKind) => void; off: boolean; empty: boolean } {
  const days = useMemo(() => dayTimes(sources, today, from), [sources, today, from]);
  const known = useMemo(() => usuals(days), [days]);
  const shown = useMemo(() => figures(known, goal), [known, goal]);
  const [picked, pick] = useState<TimeKind | null>(null);
  const kind = shown.find((f) => f.kind === picked)?.kind ?? shown[0]?.kind ?? 'revise';
  // Not counting, and nothing kept from before or from the timer: one line, and nothing drawn of nothing (ACT-53).
  const empty = !counted && days.every((d) => TIME_KINDS.every((k) => d[k].minutes === 0));
  return { days, known, shown, kind, pick, off: !counted, empty };
}

export function Lead({ shown, kind, pick, known, off }: { shown: readonly Figure[]; kind: TimeKind; pick: (k: TimeKind) => void; known: Record<TimeKind, Usual>; off: boolean }) {
  const { palette } = useTheme();
  return shown.length > 0 ? (
    <Figures figures={shown} kind={kind} onPick={pick} />
  ) : (
    <ChromeText style={[typeV2.body, styles.missing, { color: palette.secondary }]} testID="how-long-not-yet">
      {off ? t('howLong.notCounted') : notYet(known)}
    </ChromeText>
  );
}

/** A day's date over what it had, or the one line; either keeps the room of two lines, so nothing under it moves as a finger passes. */
function Words({ title, line }: { title?: string | null; line: string | null }) {
  const { palette } = useTheme();
  return (
    <View style={styles.words} accessibilityLiveRegion="polite" testID="how-long-words">
      {title ? (
        <ChromeText style={[typeV2.name, styles.centred, { color: palette.text }]} testID="how-long-title">
          {title}
        </ChromeText>
      ) : null}
      {line ? (
        <ChromeText style={[typeV2.body, styles.centred, { color: palette.secondary }]} testID="how-long-line">
          {line}
        </ChromeText>
      ) : null}
    </View>
  );
}

export function RingsPage(data: HowLongPageData & { open?: boolean }) {
  const { width } = useWindowDimensions();
  const { days, known, shown, kind, pick, off, empty } = useHowLong(data);
  const [at, setAt] = useState<number | null>(null);
  const day = at == null ? null : days[at];
  const said = day ? dayWords(day, kind) : null;
  // Nothing done of any kind: the sentence alone, no empty clock to wonder at.
  const any = known[kind].days > 0 && !empty;
  return (
    <View testID="how-long-rings-page">
      <Lead shown={shown} kind={kind} known={known} off={off} pick={(k) => { setAt(null); pick(k); }} />
      {any ? (
        <View style={styles.drawing}>
          <Rings key={kind} days={days} kind={kind} usual={known[kind]} size={clockSize(width)} picked={at} onPick={setAt} open={data.open ?? true} />
        </View>
      ) : null}
      {any ? <Words title={said?.date} line={said ? said.line : dayLine(known[kind])} /> : null}
    </View>
  );
}

export interface TodayWork {
  /** Today's pages, and those done. */
  pages: number;
  done: number;
  /** Today's share of the memorizing goal's pages done (MEM-17), 0 to 1. */
  goalDone: number;
}

/** What the clock holds for a kind: today's pages; the goal's, or a page; a usual sitting. Null with nothing to draw. */
export function hourInput(kind: TimeKind, known: Record<TimeKind, Usual>, goal: MemorizingGoal | null, work: TodayWork): HourInput | null {
  const { aPage } = known[kind];
  if (aPage == null) return null;
  if (kind === 'revise') return work.pages > 0 ? { pages: work.pages, done: work.done, aPage } : null;
  if (kind === 'read') return known.read.pages ? { pages: known.read.pages, done: 0, aPage } : null;
  const minutes = goalMinutes(goal, known.memorize);
  const pages = minutes == null ? 1 : minutes / aPage;
  return { pages, done: goal && minutes != null ? pages * Math.max(0, Math.min(1, work.goalDone)) : 0, aPage };
}

export function HourPage(data: HowLongPageData & { work: TodayWork }) {
  const { width } = useWindowDimensions();
  const { known, shown, kind, pick, off } = useHowLong(data);
  const input = hourInput(kind, known, data.goal, data.work);
  const size = clockSize(width);
  const drawn = input ? hourDrawing(input, size) : null;
  const minutes = input ? input.pages * input.aPage : 0;
  const left = input ? Math.max(0, input.pages - input.done) * input.aPage : 0;
  const line =
    kind === 'revise'
      ? shown.length === 0 ? null : todayLine(data.work.pages, Math.max(0, data.work.pages - data.work.done), minutes, left)
      : input == null
        ? null
        : kind === 'read'
          ? t('howLong.aSitting', { time: timeWords(minutes) })
          : goalMinutes(data.goal, known.memorize) != null
            ? t('howLong.todayGoal', { time: timeWords(minutes) })
            : t('howLong.aPage', { time: timeWords(minutes) });
  const words = kind === 'revise' ? t('howLong.midToday') : kind === 'read' ? t('howLong.midSitting') : goalMinutes(data.goal, known.memorize) != null ? t('howLong.midGoal') : t('howLong.midPage');
  return (
    <View testID="how-long-hour-page">
      <Lead shown={shown} kind={kind} known={known} off={off} pick={pick} />
      {drawn && input ? (
        <View style={styles.drawing}>
          <Hour input={input} kind={kind} size={size} words={words} />
        </View>
      ) : null}
      {line ? <Words line={line} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { paddingHorizontal: layoutV2.gutter + 8, paddingTop: 28, paddingBottom: 4, textAlign: 'center' },
  drawing: { alignItems: 'center', marginTop: 2 },
  words: { alignItems: 'center', paddingHorizontal: layoutV2.gutter + 8, minHeight: 48 },
  centred: { textAlign: 'center' },
});
