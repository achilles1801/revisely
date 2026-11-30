// The Activity page's one panel (BEHAVIOUR.md ACT-45, ACT-46; Majd's pick of the hierarchy mocks, Nov 29 2026, "The week opens
// into the day", of "theres a direct connection between these two sections"; boards
// ~/Documents/revisely-today-mocks/activity-hierarchy/one-*.png): the week's name and count, its seven days, and the picked
// day's card, which the day's column runs straight down into. The days swipe back week by week (useWeekSwipe); while they move
// the card lets go of its day and dims. Everything here is chrome: it stops growing at 1.4×, and no line wraps or is cut.

import React, { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, ramadanV2, typeV2 } from '../../theme/v2';
import { formatDayLong } from '../../lib/activityFormat';
import { dayMarks } from '../../lib/activityInsights';
import { spokenText } from '../../lib/passages';
import { countedDays, dateNames, placeNames, weekBack, weekLines, weekNames, weekTimeLines, type startNames } from '../../lib/weekPanel';
import type { SpotTestsDay } from '../../lib/spotTests';
import { formatNumber, t, weekdayLetters } from '../../i18n';
import { forwardIcon, START_TEXT } from '../../i18n/direction';
import { Crescent } from '../ramadan/art';
import { useRamadanHijri } from '../ramadan/useRamadanHijri';
import { Tap } from '../v2/Tap';
import { CHROME_MAX_SCALE, ChromeText } from './ChromeText';
import { FittingLine } from './FittingLine';
import { ProgressRing } from './DayParts';
import { dayFacts, type DayExtra } from './dayFacts';
import { DottedRing } from '../memorizing/DottedRing';
import { WorkedOutline } from './BlockMark';
import { useWeekSwipe, weeksDrawn } from './useWeekSwipe';
import type { CalendarData, RecitedDay } from './CalendarMonth';
import { shrinkToFit } from '../v2/shrinkToFit';

/** The panel's margin, the space between its days, and a day's disc. */
export const PANEL_MARGIN = 12;
export const DAY_GAP = 4;
export const STRIP_DISC = 36;
const CORNER = 16;
const TAB_CORNER = 14;
/** The card's ring, and the space after it. */
export const RING = { size: 68, stroke: 6, gap: 16 } as const;
export const CARD_PAD = 16;
/** A quiet fact's mark and the space after it. */
export const FACT_MARK = 15;
export const FACT_GAP = 6;
/** The › at the date's end. */
const FORWARD = 18;

/**
 * Little room (the mocks' SE and largest text): the Hijri date goes from beside the date to the quiet facts, and Today from the
 * title's line to the count's.
 */
export const panelNarrow = (width: number, fontScale: number): boolean => width < 400 || fontScale > 1.2;

/** How far into a swipe the column has let go of the card, and the card has dimmed. */
const LET_GO = 0.12;
const DIM = 0.35;

export interface WeekPanelProps {
  today: string;
  /** The day shown in the card, in the week shown. */
  day: string;
  /** Weeks back from this one, and the most there are (the account's first week). */
  back: number;
  most: number;
  onBack: (back: number) => void;
  onToday: () => void;
  onPick: (day: string) => void;
  onOpen: (day: string) => void;
  onMonth?: () => void;
  data: CalendarData;
  /** The first day that counts (the first revision, ACT-31). */
  countedFrom?: string | null;
  /** Today before anything is revised: how many pages it has and where it starts. */
  start?: { total: number; lines: ReturnType<typeof startNames> } | null;
  recited?: Map<string, RecitedDay>;
  spotTests?: Map<string, SpotTestsDay>;
  /** The minutes of some days, and the page they open (ACT-52, Revisely Dev); without them the line is as it was. */
  minutesOn?: (days: readonly string[]) => number;
  onTime?: () => void;
}

export function WeekPanel(props: WeekPanelProps) {
  const { today, day, back, most, onBack, onToday, onPick, onOpen, onMonth, data, countedFrom, minutesOn, onTime } = props;
  const { palette } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const narrow = panelNarrow(width, fontScale);
  const { pan, position, away, dir } = useWeekSwipe({ back, most, width, onLand: onBack });
  // The row holds every week it draws, from the earliest: a week outside its box is off screen to Android, and TalkBack had none
  // of the days of a week swiped to. Each week's place on the screen is its own whatever the row holds, so landing moves nothing.
  const drawn = weeksDrawn(back, most);
  const first = drawn[0];
  const rowBox = { width: drawn.length * width, marginStart: -first * width };
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -dir * position.value * width }] }));
  const week = weekBack(today, back);
  const counted = countedDays(week, today, countedFrom);
  const done = counted.filter((d) => dayMarks(d, data).ring != null).length;
  const readMinutes = data.read.filter((r) => week.includes(r.day)).reduce((n, r) => n + (r.minutes ?? 0), 0);
  const column = week.indexOf(day);

  const actions = [
    ...(back < most ? [{ name: 'decrement', label: t('activity.calendar.previousWeek') }] : []),
    ...(back > 0 ? [{ name: 'increment', label: t('activity.calendar.nextWeek') }] : []),
  ];
  const todayChip =
    back > 0 ? (
      <Tap
        onPress={onToday}
        accessibilityRole="button"
        accessibilityLabel={t('common.today')}
        accessibilityHint={t('activity.oneTab.backToThisWeek')}
        hitSlop={narrow ? { top: 0, bottom: 8, left: 8, right: 8 } : 8}
        style={[styles.chip, narrow && styles.chipOnCount, { backgroundColor: palette.accentSubtle }]}
        testID="calendar-today"
      >
        <ChromeText style={[typeV2.meta, styles.chipText, { color: palette.subtleText }]} numberOfLines={1}>
          {t('common.today')}
        </ChromeText>
      </Tap>
    ) : null;
  return (
    <View testID="calendar-strip">
      <View style={styles.head}>
        <FittingLine
          lines={weekNames(today, back)}
          color={palette.text}
          style={styles.title}
          containerStyle={styles.grow}
          accessibilityRole="header"
          accessibilityActions={actions}
          onAccessibilityAction={(e) => onBack(e.nativeEvent.actionName === 'decrement' ? Math.min(most, back + 1) : Math.max(0, back - 1))}
          testID="calendar-strip-title"
        />
        {narrow ? null : todayChip}
        {onMonth ? (
          <Tap onPress={onMonth} accessibilityRole="button" accessibilityLabel={t('activity.oneTab.openMonth')} hitSlop={8} style={styles.monthLink} testID="calendar-month-link">
            <ChromeText style={[styles.month, { color: palette.link }]} numberOfLines={1}>
              {t('activity.oneTab.month')}
            </ChromeText>
            <Ionicons name={forwardIcon()} size={16} color={palette.link} />
          </Tap>
        ) : null}
      </View>
      <View style={styles.count}>
        {onTime && minutesOn && !data.waiting ? (
          // The week's time, and how long today takes (ACT-52): the whole line, 44 pt to the touch.
          <Tap
            onPress={onTime}
            accessibilityRole="button"
            accessibilityLabel={spokenText(weekTimeLines(done, counted.length, minutesOn(week))[0])}
            accessibilityHint={t('howLong.weekHint')}
            hitSlop={{ top: 12, bottom: 14, left: 0, right: 0 }}
            style={styles.time}
            testID="calendar-week-time"
          >
            <FittingLine lines={weekTimeLines(done, counted.length, minutesOn(week))} color={palette.secondary} containerStyle={styles.shrink} testID="calendar-week-line" />
            <Ionicons name={forwardIcon()} size={13} color={palette.secondary} />
          </Tap>
        ) : (
          <FittingLine
            lines={data.waiting ? [' '] : weekLines(done, counted.length, readMinutes)}
            color={palette.secondary}
            containerStyle={styles.grow}
            testID="calendar-week-line"
          />
        )}
        {narrow ? todayChip : null}
      </View>
      <GestureDetector gesture={pan}>
        {/* The weeks, side by side: each a screen's width, its place by its weeks back, so landing moves nothing. */}
        <View style={styles.window} testID="week-window">
          <Animated.View style={[rowBox, row]} testID="week-row">
            {drawn.map((b) => {
              const days = weekBack(today, b);
              const shown = b === back;
              return (
                // Each keeps its view as it becomes the one shown: the one shown stands in the layout (the strip is its height).
                <View
                  key={days[0]}
                  style={[{ width }, shown ? { marginStart: (first - b) * width } : [styles.beside, { start: (first - b) * width }]]}
                  accessibilityElementsHidden={!shown}
                  importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
                  testID={shown ? 'calendar-week-shown' : `calendar-week-beside-${days[0]}`}
                >
                  <View style={styles.week} testID={shown ? 'week-days' : undefined}>
                    {days.map((d, i) => (
                      <DayColumn key={d} day={d} letter={weekdayLetters()[i]} picked={shown && d === day} away={away} today={today} data={data} onPick={onPick} />
                    ))}
                  </View>
                </View>
              );
            })}
          </Animated.View>
        </View>
      </GestureDetector>
      <DayCard {...props} column={column} away={away} narrow={narrow} width={width} onOpen={onOpen} />
    </View>
  );
}

/** A day: its letter and its ring, on the panel's grey when it is the one picked. No marks: its card says them, and Month has them. */
function DayColumn({
  day,
  letter,
  picked,
  away,
  today,
  data,
  onPick,
}: {
  day: string;
  letter: string;
  picked: boolean;
  away: SharedValue<number>;
  today: string;
  data: CalendarData;
  onPick: (day: string) => void;
}) {
  const { palette } = useTheme();
  const m = dayMarks(day, data);
  return (
    <Tap
      onPress={() => onPick(day)}
      accessibilityRole="button"
      accessibilityState={{ selected: picked }}
      accessibilityLabel={[
        formatDayLong(day),
        m.ring != null ? t('activity.calendar.cellRevised', { n: Math.round(m.ring * 100) }) : null,
        m.memorized ? t('activity.calendar.cellMemorized') : null,
        m.worked ? t('activity.calendar.cellWorked') : null,
        m.read ? t('activity.calendar.cellRead') : null,
        m.note ? t('activity.calendar.cellNote') : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={styles.day}
      testID={`calendar-day-${day}`}
    >
      {picked ? <Column away={away} color={palette.panel} /> : null}
      <ChromeText style={[styles.letter, { color: palette.secondary }]} numberOfLines={1}>
        {letter}
      </ChromeText>
      <Disc ring={m.ring ?? (day === today ? 0 : null)} isToday={day === today} worked={m.worked} number={Number(day.slice(8))} />
    </Tap>
  );
}

/** The picked day's column, running into the card under it; it lets go as the days move. */
function Column({ away, color }: { away: SharedValue<number>; color: string }) {
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(away.value, [0, LET_GO], [1, 0], Extrapolation.CLAMP) }));
  return <Animated.View pointerEvents="none" style={[styles.column, { backgroundColor: color }, fade]} testID="calendar-column" />;
}

/** A day's disc: filled once done, its ring for a part, today's empty ring before anything, worked on with none of them the timeline's outline; the number in it. */
function Disc({ ring, isToday, worked, number }: { ring: number | null; isToday: boolean; worked?: boolean; number: number }) {
  const { palette } = useTheme();
  const stroke = 2.5;
  const r = (STRIP_DISC - stroke) / 2;
  const c = 2 * Math.PI * r;
  const done = ring != null && ring >= 1;
  return (
    <View style={styles.disc}>
      {ring != null && !done ? (
        <Svg width={STRIP_DISC} height={STRIP_DISC} style={StyleSheet.absoluteFill}>
          <Circle cx={STRIP_DISC / 2} cy={STRIP_DISC / 2} r={r} stroke={palette.track} strokeWidth={stroke} fill="none" />
          {ring > 0 ? (
            <Circle
              cx={STRIP_DISC / 2}
              cy={STRIP_DISC / 2}
              r={r}
              stroke={palette.doneText}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${c * Math.min(1, ring)} ${c}`}
              strokeLinecap="round"
              transform={`rotate(-90 ${STRIP_DISC / 2} ${STRIP_DISC / 2})`}
            />
          ) : null}
        </Svg>
      ) : null}
      {done ? <View style={[StyleSheet.absoluteFill, styles.full, { backgroundColor: palette.done }]} /> : null}
      {worked && ring == null ? <WorkedOutline disc={STRIP_DISC} /> : null}
      <ChromeText
        {...shrinkToFit([styles.number, { color: done ? palette.onDone : isToday ? palette.accentText : ring != null ? palette.doneText : palette.secondary, fontWeight: ring != null ? '600' : '400' }])}
        numberOfLines={1}
        minimumFontScale={0.6}
      >
        {formatNumber(number)}
      </ChromeText>
    </View>
  );
}

/** The picked day: its date, its ring and figure, where, and the quiet facts. The whole of it opens the day. */
function DayCard({
  day,
  today,
  data,
  start,
  recited,
  spotTests,
  onOpen,
  column,
  away,
  narrow,
  width,
}: WeekPanelProps & { column: number; away: SharedValue<number>; narrow: boolean; width: number }) {
  const { palette, isDark } = useTheme();
  const hijri = useRamadanHijri(day, today);
  const facts = dayFacts(day, data, recited?.get(day)?.takes ?? 0, spotTests?.get(day));
  const { revised } = facts;
  // Until the day's items are in, nothing of it, its takes too: part of a day reads as all of it (ACT-36).
  const waiting = !!data.waiting && !revised;
  const extras = waiting ? [] : facts.extras;
  // Today before anything: what it has and where to start, as Home says it. Never while the day's items aren't in.
  const begin = !revised && day === today && !data.waiting ? (start ?? null) : null;
  const ring = revised
    ? { share: revised.share, figure: revised.figure, lines: placeNames(revised.pages) }
    : begin
      ? { share: 0, figure: t('common.nOfTotal', { n: 0, total: begin.total }), lines: begin.lines }
      : null;
  // The words' room: the panel's inside, less the ring; the facts go under the whole card's width where there's no ring.
  const inside = width - 2 * (PANEL_MARGIN + CARD_PAD);
  const room = ring ? inside - RING.size - RING.gap : inside;
  const said = [
    hijri ? `${formatDayLong(day)}, ${hijri}` : formatDayLong(day),
    ring ? `${ring.figure} ${t('activity.oneTab.revised')}${ring.lines[0] ? `, ${spokenText(ring.lines[0])}` : ''}` : null,
    revised?.minutes ?? null,
    ...extras.map((e) => e.text),
    !ring && extras.length === 0 && !waiting ? t('activity.calendar.entryNothing') : null,
  ]
    .filter(Boolean)
    .join('. ');
  const card = useAnimatedStyle(() => {
    // Under the first or the last day's column the card's corner is square, and round once it has let go.
    const free = interpolate(away.value, [0, LET_GO], [0, CORNER], Extrapolation.CLAMP);
    return { borderTopStartRadius: column === 0 ? free : CORNER, borderTopEndRadius: column === 6 ? free : CORNER };
  }, [column]);
  const dim = useAnimatedStyle(() => ({ opacity: interpolate(away.value, [0, DIM], [1, DIM], Extrapolation.CLAMP) }));
  const tokens = ramadanV2(isDark, palette.accent);
  // The date's room: the card's inside, less the › and the Hijri date beside it (measured: its words' width is the phone's).
  const [hijriWidth, setHijriWidth] = useState<number | null>(null);
  const beside = hijri != null && !narrow;
  const dateRoom = beside ? (hijriWidth == null ? null : inside - FORWARD - 8 - hijriWidth - 8) : inside - FORWARD - 8;
  const moon = (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Crescent size={13} tokens={tokens} />
    </View>
  );
  const fact = (key: string, mark: React.ReactNode, lines: readonly string[], testID: string) => (
    <View key={key} style={styles.fact} testID={testID}>
      <View style={styles.factMark}>{mark}</View>
      <FittingLine lines={lines} color={palette.secondary} room={room - FACT_MARK - FACT_GAP} testID={`${testID}-text`} />
    </View>
  );
  const extraMark = (key: DayExtra['key']) =>
    key === 'worked' ? (
      <DottedRing size={9} width={1.5} color={palette.done} />
    ) : key === 'memorized' || key === 'read' ? (
      <View style={[styles.markDot, { backgroundColor: key === 'memorized' ? palette.primary : palette.text }]} />
    ) : (
      <Ionicons name={key === 'recited' ? 'mic-outline' : 'shuffle'} size={15} color={palette.secondary} />
    );
  const quiet = [
    hijri && narrow ? fact('hijri', moon, [hijri], 'preview-hijri') : null,
    revised?.minutes ? fact('time', <Ionicons name="time-outline" size={15} color={palette.secondary} />, [revised.minutes], 'preview-time') : null,
    ...extras.map((e) => fact(e.key, extraMark(e.key), e.lines, `preview-extra-${e.key}`)),
  ].filter(Boolean);
  const quietLine =
    quiet.length > 0 ? (
      <View style={styles.facts} testID="preview-extras">
        {quiet}
      </View>
    ) : null;
  return (
    <Animated.View
      style={[styles.card, { backgroundColor: palette.panel }, card]}
      testID="calendar-preview"
    >
      <Tap onPress={() => onOpen(day)} accessibilityRole="button" accessibilityLabel={said} accessibilityHint={t('activity.calendar.openTheDay')} style={styles.open} testID="preview-open">
        <Animated.View style={dim} testID="preview-dim">
          <View style={styles.dateRow}>
            <FittingLine lines={dateNames(day)} color={palette.text} style={styles.date} room={dateRoom} containerStyle={styles.shrink} testID="preview-date" />
            {beside ? (
              <View style={styles.hijri} onLayout={(e) => setHijriWidth(e.nativeEvent.layout.width)} testID="preview-hijri">
                {moon}
                <ChromeText style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={1}>
                  {hijri}
                </ChromeText>
              </View>
            ) : null}
            <View style={styles.forward}>
              <Ionicons name={forwardIcon()} size={FORWARD} color={palette.secondary} />
            </View>
          </View>
          {ring ? (
            <View style={styles.ringRow} testID="preview-ring">
              <ProgressRing fraction={ring.share} done={ring.share >= 1} size={RING.size} stroke={RING.stroke} color={palette.doneText} bareAtZero />
              <View style={styles.grow}>
                {/* One line: it shrinks before it would be cut (an SE at its largest text). */}
                <Text
                  {...shrinkToFit([styles.figure, START_TEXT, { color: palette.text }])}
                  numberOfLines={1}
                  minimumFontScale={0.6}
                  maxFontSizeMultiplier={CHROME_MAX_SCALE}
                  testID="preview-ring-figure"
                >
                  {ring.figure}
                  <Text style={[typeV2.body, { color: palette.secondary }]}>{` ${t('activity.oneTab.revised')}`}</Text>
                </Text>
                {ring.lines.length > 0 ? <FittingLine lines={ring.lines} color={palette.secondary} style={typeV2.body} testID="preview-place" /> : null}
                {quietLine}
              </View>
            </View>
          ) : waiting ? (
            // The room its ring will take, so the card and the sections under it stay put as it comes in.
            // (The Hijri date, where it is on the quiet line, isn't one of the day's items.)
            <View style={styles.ringRow} testID="preview-waiting">
              {quietLine}
            </View>
          ) : (
            <>
              {extras.length === 0 ? (
                <ChromeText style={[typeV2.body, styles.nothing, { color: palette.secondary }]} numberOfLines={1} testID="preview-nothing">
                  {t('activity.calendar.entryNothing')}
                </ChromeText>
              ) : null}
              {quietLine}
            </>
          )}
        </Animated.View>
      </Tap>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  time: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 3 },
  shrink: { flexShrink: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 38, paddingTop: 8, paddingHorizontal: layoutV2.gutter },
  title: { fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: -0.4 },
  month: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  monthLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  chip: { minHeight: 30, borderRadius: 15, paddingHorizontal: 12, justifyContent: 'center' },
  // On the count's line it is taller than the line, and takes no more of it than the line has: as Today came and went the week and
  // its card moved 12 pt under the finger (the SE's pictures, Nov 30 2026).
  chipOnCount: { marginTop: -3, marginBottom: -9 },
  chipText: { fontWeight: '600' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 1, paddingHorizontal: layoutV2.gutter },
  window: { overflow: 'hidden' },
  week: { flexDirection: 'row', gap: DAY_GAP, paddingTop: 8, paddingHorizontal: PANEL_MARGIN },
  beside: { position: 'absolute', top: 0, bottom: 0 },
  day: { flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 12 },
  column: { ...StyleSheet.absoluteFillObject, borderTopLeftRadius: TAB_CORNER, borderTopRightRadius: TAB_CORNER },
  letter: { fontSize: 12, lineHeight: 15 },
  disc: { width: STRIP_DISC, height: STRIP_DISC, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  full: { borderRadius: STRIP_DISC / 2 },
  number: { fontSize: 15, lineHeight: 19, fontVariant: ['tabular-nums'] },
  card: { marginHorizontal: PANEL_MARGIN, borderBottomLeftRadius: CORNER, borderBottomRightRadius: CORNER },
  open: { paddingTop: 12, paddingHorizontal: CARD_PAD, paddingBottom: 14 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 },
  date: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  hijri: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  forward: { marginStart: 'auto' },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: RING.gap, marginTop: 10, minHeight: 75 },
  figure: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.5 },
  nothing: { marginTop: 6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 5 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: FACT_GAP },
  factMark: { width: FACT_MARK, alignItems: 'center' },
  markDot: { width: 6, height: 6, borderRadius: 3 },
});
