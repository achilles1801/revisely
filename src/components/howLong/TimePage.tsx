// The time tab (ACT-58, ACT-59; Revisely Dev's Testing; Majd, Dec 1 2026: Consistency and Pace on one tab, how long reading, revising and
// memorizing take, by page, surah, juz and day, all three alike, "but we should only show the user metrics that they actually emit", and
// how long everything they set takes). First and large, a page's time for each thing; under it one drawing, Coverage's sun with time for
// its petals, turned by a thumb anywhere ("turning is def better than arrows"); under that, what is lit, or what everything they set
// takes and where to change it. Nothing here is changed by itself, and nothing says fast or slow.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, Pressable, StyleSheet, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useReduceMotion } from '../../design/motion';
import { formatNumber, formatNumeral, t } from '../../i18n';
import { restSaid, type RestAction } from '../../lib/howLong/partWords';
import { whole } from '../../lib/howLong/parts';
import type { TimeCut } from '../../lib/howLong/turn';
import { timeDrawing } from '../../lib/howLong/turnDrawing';
import { litIn, timeViews, type TimeView } from '../../lib/howLong/turnView';
import type { DayTime, TimeKind, Usual } from '../../lib/howLong/times';
import { stepped } from '../../lib/sunMove';
import { sunRadii, type SunFrame } from '../../lib/sunView';
import type { SunRounds } from '../../lib/sunWords';
import { layoutV2 } from '../../theme/v2';
import { CutRow, ROW_HEIGHT } from '../activity/SunCutRow';
import { Action, useSunRoom, Words } from '../activity/sunPageParts';
import { useOpening } from '../activity/sunParts';
import { useSunMover, type SunTold } from '../activity/useSunMover';
import { labelScale, TimeSun } from './TimeSun';
import { Lead, useHowLong, type HowLongPageData } from './HowLongPage';

/** What they set: the day's pages, and the whole round of them. */
export interface TimePlan {
  perDay: number;
  pages: number;
  /** The days the round takes; null with no plan. */
  days: number | null;
}

export interface TimePageProps extends HowLongPageData {
  /** The pages memorized, for what they have of each juz and surah. */
  memorized: readonly number[];
  plan: TimePlan | null;
  onEditSchedule?: () => void;
  /** The memorizing goal's sheet; none where the account has no memorizing. */
  onGoal?: () => void;
}

export function TimePage({ memorized, plan, onEditSchedule, onGoal, ...data }: TimePageProps) {
  const { days, known, shown, kind, pick, off } = useHowLong(data);
  const { sources, today, goal } = data;
  const views = useMemo(() => timeViews(kind, sources, days, memorized), [kind, sources, days, memorized]);
  return (
    <View testID="time-page">
      <Lead shown={shown} kind={kind} known={known} off={off} pick={pick} />
      {views.length > 0 ? (
        <Turned views={views} kind={kind} days={days} usual={known[kind]} today={today} goal={goal} plan={plan} onEditSchedule={onEditSchedule} onGoal={onGoal} />
      ) : null}
    </View>
  );
}

const HINTS = { day: 'howLong.ringsHint', juz: 'sun.moveHintJuz', surah: 'sun.moveHintSurah' } as const;
const CUTS = { day: 'howLong.cutDay', juz: 'howLong.cutJuz', surah: 'howLong.cutSurah' } as const;
const DAYS_OF = { revise: 'howLong.daysRevised', read: 'howLong.daysRead', memorize: 'howLong.daysMemorized' } as const;
const WORDS_TOP = 12;
/** A letter's width over its type size, a little over what it is. */
const WIDE = 0.58;
/** The figures over it, and under it the capsule, what is said at rest, and the button. */
const FIGURES = 112;
const SAID = 147;
const BUTTON = 62;
/** The least it is: on an SE all of the page fits with it, and its middle has room for a word at the largest text. */
const LEAST = 212;

/**
 * The drawing's side: as wide as the screen, or what the figures, the words and a button leave of the height. The same for all three things
 * (reading has no button), so nothing jumps from one to the next. At usual text Revo's button is beside this page's, not under it.
 */
export function timeBox({ width, height, revo, fontScale }: { width: number; height: number; revo: number; fontScale: number }): number {
  const words = (FIGURES + SAID + BUTTON) * Math.min(Math.max(1, fontScale), 1.2);
  return Math.floor(Math.min(width, 470, Math.max(LEAST, height - (fontScale > 1.2 ? revo : 16) - words)));
}

/** The days with any of it, of those looked at: the number, and the share of the ring round it. */
function daysWithAny(u: Usual, days: readonly DayTime[]): SunRounds {
  // The longest that fits the middle: on an SE there is room for "days" alone, and never for a bare number.
  const units = [t('howLong.ofDays', { count: days.length }), t('howLong.daysShort', { count: u.days })].map((text) => ({ text, em: text.length * WIDE }));
  return { text: formatNumeral(String(u.days)), units, first: false, share: days.length === 0 ? 0 : u.days / days.length };
}

function Turned({
  views,
  kind,
  days,
  usual,
  today,
  goal,
  plan,
  onEditSchedule,
  onGoal,
}: {
  views: readonly TimeView[];
  kind: TimeKind;
  days: readonly DayTime[];
  usual: Usual;
  today: string;
} & Pick<TimePageProps, 'goal' | 'plan' | 'onEditSchedule' | 'onGoal'>) {
  const [chosen, setChosen] = useState<TimeCut>('day');
  const view = views.find((v) => v.cut === chosen) ?? views[0];
  const cuts = views.map((v) => v.cut);
  const rest = useMemo(() => {
    const all = plan && plan.days != null ? whole(usual.aPage, plan.perDay, plan.pages, plan.days) : null;
    return restSaid(kind, usual, { whole: all, perDay: plan?.perDay ?? 0, goal });
  }, [kind, usual, plan, goal]);
  const onRest: Record<Exclude<RestAction, null>, (() => void) | undefined> = { schedule: onEditSchedule, goal: onGoal };
  const onAction = rest?.action ? onRest[rest.action] : undefined;
  const actionLabel = rest?.action === 'schedule' ? t('howLong.editSchedule') : goal ? t('howLong.changeGoal') : t('howLong.setGoal');

  const still = useReduceMotion();
  const { width } = useWindowDimensions();
  const room = useSunRoom(onAction != null);
  const box = timeBox({ width, height: room.height, revo: room.revo, fontScale: room.fontScale });
  const mirrored = I18nManager.isRTL;
  const frame: SunFrame = useMemo(() => ({ size: box, ...sunRadii(box), mirrored }), [box, mirrored]);
  const drawing = useMemo(() => timeDrawing(view, frame, today, labelScale(room.fontScale), !still), [view, frame, today, room.fontScale, still]);
  const { layout } = drawing;
  const rounds = useMemo(() => daysWithAny(usual, days), [usual, days]);
  // The first step from nothing lit: today, or the first part.
  const start = 0;
  const shown = useCallback((told: SunTold) => (told == null || told === 'middle' ? null : litIn(view, told)), [view]);

  const { opening, t: clock, end } = useOpening(!still);
  const mover = useSunMover({ layout, frame, start, shown, hasMiddle: false, still, onMove: () => opening && end(), testID: 'time-sun' });
  const { told, rest: toRest, go, kept } = mover;
  // Another drawing while it opens: the cover is the first one's.
  const first = useRef(view);
  useEffect(() => {
    if (first.current !== view) end();
  }, [view, end]);

  const unit = shown(told);
  const lit = unit == null ? null : view.said(unit);
  const here = layout.units.findIndex((u) => u.unit === unit);
  const of = layout.units.length;
  const spoken = here >= 0 ? here : start;
  const said = view.said(layout.units[spoken].unit);
  const value = said ? t('howLong.turnValue', { said: [said.title, ...said.lines].join('. '), n: spoken + 1, of }) : undefined;
  const onStep = (e: AccessibilityActionEvent) => {
    const by = e.nativeEvent.actionName === 'increment' ? 1 : e.nativeEvent.actionName === 'decrement' ? -1 : 0;
    if (by !== 0) go(here >= 0 ? stepped(here, by, of) : start);
  };

  // ── A drag begins anywhere but on the pills and the button ──
  const controls = useRef({ row: 0, words: 0, action: null as { from: number; to: number } | null });
  const isLit = lit != null;
  const keep = useCallback(() => {
    const { row, words, action } = controls.current;
    // Under what is lit the button is gone.
    const button = action && !isLit ? [{ from: words + WORDS_TOP + action.from, to: words + WORDS_TOP + action.to }] : [];
    kept.value = [{ from: row, to: row + ROW_HEIGHT }, ...button];
  }, [kept, isLit]);
  useEffect(keep, [keep]);
  const side = room.fontScale > 1.2 || room.small ? 18 : 24;
  return (
    <GestureDetector gesture={mover.onPage}>
      <Pressable
        onPress={toRest}
        disabled={!isLit}
        accessible={false}
        style={[styles.page, { minHeight: room.height - layoutV2.rowPad - FIGURES, marginBottom: -room.revo }]}
        testID="time-turned"
      >
        <TimeSun
          drawing={drawing}
          kind={kind}
          frame={frame}
          fontScale={room.fontScale}
          rounds={rounds}
          mover={mover}
          still={still}
          opening={opening ? clock : null}
          label={t('howLong.turnLabel', { cut: t(CUTS[view.cut]), days: t(DAYS_OF[kind], { count: days.length, n: formatNumber(usual.days) }) })}
          hint={t(HINTS[view.cut])}
          value={value}
          onAction={onStep}
        />
        {cuts.length > 1 ? (
          <View
            style={styles.row}
            onLayout={(e) => {
              controls.current.row = e.nativeEvent.layout.y;
              keep();
            }}
          >
            <CutRow cut={view.cut} cuts={cuts} name={(c) => t(CUTS[c])} onCut={setChosen} testID="time-cut" />
          </View>
        ) : null}
        <View
          style={[styles.words, { paddingHorizontal: side }]}
          onLayout={(e) => {
            controls.current.words = e.nativeEvent.layout.y;
            keep();
          }}
          testID="time-says"
        >
          {/* At rest it keeps its room while what is lit is over it, so nothing under it moves. */}
          <View
            style={[styles.rest, isLit && styles.under]}
            pointerEvents={isLit ? 'none' : 'auto'}
            accessibilityElementsHidden={isLit}
            importantForAccessibility={isLit ? 'no-hide-descendants' : 'auto'}
            testID="time-at-rest"
          >
            {rest ? <Words words={rest} size={room.title} testID="time-rest" /> : null}
            {rest && onAction ? (
              <View
                style={styles.action}
                onLayout={(e) => {
                  const { y, height } = e.nativeEvent.layout;
                  controls.current.action = { from: y, to: y + height };
                  keep();
                }}
              >
                <Action label={actionLabel} onPress={onAction} side={room.small ? 18 : 26} testID={`time-${rest.action}`} />
              </View>
            ) : null}
          </View>
          {lit ? (
            <View style={[styles.over, { paddingHorizontal: side }]} pointerEvents="none" accessibilityLiveRegion="polite">
              <Words words={lit} size={room.title} testID="time-lit-words" />
            </View>
          ) : null}
        </View>
      </Pressable>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: 'center' },
  row: { marginTop: 4 },
  words: { alignSelf: 'stretch', paddingTop: WORDS_TOP },
  // As tall as three lines and a title, so a lit one's words never push or fall outside it.
  rest: { minHeight: 96 },
  under: { opacity: 0 },
  over: { position: 'absolute', top: WORDS_TOP, start: 0, end: 0 },
  action: { paddingTop: 14, alignItems: 'center' },
});
