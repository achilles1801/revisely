// The Activity page's one panel (BEHAVIOUR.md ACT-45, ACT-46; Majd's pick of the hierarchy mocks, Nov 29 2026, "The week opens
// into the day", of "theres a direct connection between these two sections"; boards
// ~/Documents/revisely-today-mocks/activity-hierarchy/one-*.png): the week's name and count, its seven days, and the picked
// day's card, which the day's column runs straight down into. The days swipe back week by week (useWeekSwipe); while they move
// the card lets go of its day and dims. Everything here is chrome: it stops growing at 1.4×, and no line wraps or is cut.

import { InnerCircle } from '../memorizing/HomeMemorizing';
import type { InnerRing } from '../../lib/memorizing/today';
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
import { countedDays, dateNames, placeNames, weekBack, weekLines, weekNames, type startNames } from '../../lib/weekPanel';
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
import { SEAL_GOLD } from '../../theme/seal';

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
  /** Today's memorizing ring, as Home's (HOME-11): inside today's ring, with a goal. */
  todayInner?: InnerRing | null;
  /** Today before anything is revised: how many pages it has and where it starts. */
  start?: { total: number; lines: ReturnType<typeof startNames> } | null;
  recited?: Map<string, RecitedDay>;
  spotTests?: Map<string, SpotTestsDay>;
}

export function WeekPanel(props: WeekPanelProps) {
  const { today, data, countedFrom, back } = props;
  const week = weekBack(today, back);
  const counted = countedDays(week, today, countedFrom);
  const done = counted.filter((d) => dayMarks(d, data).ring != null).length;
  const readMinutes = data.read.filter((r) => week.includes(r.day)).reduce((n, r) => n + (r.minutes ?? 0), 0);
  const look = (d: string): DayLook => {
    const m = dayMarks(d, data);
    return {
      ring: m.ring ?? (d === today ? 0 : null),
      worked: m.worked,
      label: [
        formatDayLong(d),
        m.ring != null ? t('activity.calendar.cellRevised', { n: Math.round(m.ring * 100) }) : null,
        m.memorized ? t('activity.calendar.cellMemorized') : null,
        m.worked ? t('activity.calendar.cellWorked') : null,
        m.read ? t('activity.calendar.cellRead') : null,
        m.note ? t('activity.calendar.cellNote') : null,
      ]
        .filter(Boolean)
        .join(', '),
    };
  };
  return (
    <WeekDays
      {...props}
      count={data.waiting ? [' '] : weekLines(done, counted.length, readMinutes)}
      look={look}
      card={({ column, away, narrow, width }) => <DayCard {...props} column={column} away={away} narrow={narrow} width={width} />}
    />
  );
}

/** How a day of the week is drawn: its ring (a share done, 0 for an empty one, null for none), worked on, or gold; what VoiceOver says. */
export interface DayLook {
  ring: number | null;
  worked?: boolean;
  /** Filled gold (Memorization's "Surah as hero": something memorized that day). */
  gold?: boolean;
  label: string;
}

export interface WeekDaysProps {
  today: string;
  /** The day picked, in the week shown. */
  day: string;
  back: number;
  most: number;
  onBack: (back: number) => void;
  onToday: () => void;
  onPick: (day: string) => void;
  onMonth?: () => void;
  /** The grey line under the week's name. */
  count: readonly string[];
  look: (day: string) => DayLook;
  /** Today's column says Today over its disc, not its weekday's letter. */
  todayWord?: boolean;
  /** The picked day's card, under the days: the picked day's column runs into it. */
  card: (at: { column: number; away: SharedValue<number>; narrow: boolean; width: number }) => React.ReactNode;
}

/**
 * The week, as Activity's panel has it: its name (Today to come back, Month), its grey line, and its seven days, which swipe back
 * week by week (useWeekSwipe); under them the picked day's card. Memorization's "Surah as hero" has it too, with its own days and
 * card (Majd, Dec 7 2026: "essentially what we use on activity").
 */
export function WeekDays({ today, day, back, most, onBack, onToday, onPick, onMonth, count, look, todayWord, card }: WeekDaysProps) {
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
        <FittingLine lines={count} color={palette.secondary} containerStyle={styles.grow} testID="calendar-week-line" />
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
                      <DayColumn
                        key={d}
                        day={d}
                        letter={todayWord && d === today ? t('common.today') : weekdayLetters()[i]}
                        isToday={d === today}
                        strong={!!todayWord && d === today}
                        look={look(d)}
                        picked={shown && d === day}
                        away={away}
                        onPick={onPick}
                      />
                    ))}
                  </View>
                </View>
              );
            })}
          </Animated.View>
        </View>
      </GestureDetector>
      {card({ column, away, narrow, width })}
    </View>
  );
}

/** A day: its letter and its disc, on the panel's grey when it is the one picked. No marks: its card says them, and Month has them. */
function DayColumn({
  day,
  letter,
  isToday,
  strong,
  look,
  picked,
  away,
  onPick,
}: {
  day: string;
  letter: string;
  isToday: boolean;
  /** Its letter in the accent (Today, said). */
  strong: boolean;
  look: DayLook;
  picked: boolean;
  away: SharedValue<number>;
  onPick: (day: string) => void;
}) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={() => onPick(day)}
      accessibilityRole="button"
      accessibilityState={{ selected: picked }}
      accessibilityLabel={look.label}
      style={styles.day}
      testID={`calendar-day-${day}`}
    >
      {picked ? <Column away={away} color={palette.panel} /> : null}
      <ChromeText
        {...shrinkToFit([styles.letter, { color: strong ? palette.accentText : palette.secondary }, strong && styles.letterStrong])}
        numberOfLines={1}
        minimumFontScale={0.6}
      >
        {letter}
      </ChromeText>
      <Disc ring={look.ring} isToday={isToday} worked={look.worked} gold={look.gold} number={Number(day.slice(8))} />
    </Tap>
  );
}

/** The picked day's column, running into the card under it; it lets go as the days move. */
function Column({ away, color }: { away: SharedValue<number>; color: string }) {
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(away.value, [0, LET_GO], [1, 0], Extrapolation.CLAMP) }));
  return <Animated.View pointerEvents="none" style={[styles.column, { backgroundColor: color }, fade]} testID="calendar-column" />;
}

/**
 * A day's disc: filled once done, its ring for a part, today's empty ring before anything, worked on with none of them the timeline's
 * outline; filled gold for something memorized ("Surah as hero"); the number in it.
 */
function Disc({ ring, isToday, worked, gold, number }: { ring: number | null; isToday: boolean; worked?: boolean; gold?: boolean; number: number }) {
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
      {gold ? <View style={[StyleSheet.absoluteFill, styles.full, { backgroundColor: SEAL_GOLD.mid }]} testID="disc-gold" /> : null}
      {worked && ring == null && !gold ? <WorkedOutline disc={STRIP_DISC} /> : null}
      <ChromeText
        {...shrinkToFit([
          styles.number,
          {
            color: gold ? SEAL_GOLD.ink : done ? palette.onDone : isToday ? palette.accentText : ring != null ? palette.doneText : palette.secondary,
            fontWeight: ring != null || gold ? '600' : '400',
          },
        ])}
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
  todayInner,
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
  const facts = dayFacts(day, data, recited?.get(day)?.takes ?? 0, spotTests?.get(day), recited?.get(day)?.adds ?? 0);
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
    waiting ? null : facts.time,
    ...extras.map((e) => e.text),
    !ring && extras.length === 0 && !waiting ? t('activity.calendar.entryNothing') : null,
  ]
    .filter(Boolean)
    .join('. ');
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
      <Ionicons name={key === 'recited' ? 'mic-outline' : key === 'ahead' ? 'play-forward-outline' : 'shuffle'} size={15} color={palette.secondary} />
    );
  const quiet = [
    hijri && narrow ? fact('hijri', moon, [hijri], 'preview-hijri') : null,
    // The day's time, everything timed added up (ACT-64).
    !waiting && facts.time ? fact('time', <Ionicons name="time-outline" size={15} color={palette.secondary} />, [facts.time], 'preview-time') : null,
    ...extras.map((e) => fact(e.key, extraMark(e.key), e.lines, `preview-extra-${e.key}`)),
  ].filter(Boolean);
  const quietLine =
    quiet.length > 0 ? (
      <View style={styles.facts} testID="preview-extras">
        {quiet}
      </View>
    ) : null;
  return (
    <DayCardFrame column={column} away={away} onPress={() => onOpen(day)} label={said}>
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
              <ProgressRing fraction={ring.share} done={ring.share >= 1} size={RING.size} stroke={RING.stroke} color={palette.doneText} dashedAtZero>
                {/* Today's memorizing inside it, as on Home (Majd, Dec 4 2026: "shouldn't it have the same inner circle or whatever for the
                    memorized goal?"). */}
                {day === today && todayInner ? <InnerCircle size={RING.size} state={todayInner} inset={RING.stroke + 8} stroke={5} /> : null}
              </ProgressRing>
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
    </DayCardFrame>
  );
}

/**
 * The picked day's card as it stands under the days: the panel's grey, its top corner square under the first or the last day's
 * column until the days move, and dimmed while they do. The whole of it is one button.
 */
export function DayCardFrame({
  column,
  away,
  onPress,
  label,
  hint = t('activity.calendar.openTheDay'),
  disabled,
  children,
}: {
  column: number;
  away: SharedValue<number>;
  onPress: () => void;
  label: string;
  hint?: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const { palette } = useTheme();
  const card = useAnimatedStyle(() => {
    // Under the first or the last day's column the card's corner is square, and round once it has let go.
    const free = interpolate(away.value, [0, LET_GO], [0, CORNER], Extrapolation.CLAMP);
    return { borderTopStartRadius: column === 0 ? free : CORNER, borderTopEndRadius: column === 6 ? free : CORNER };
  }, [column]);
  const dim = useAnimatedStyle(() => ({ opacity: interpolate(away.value, [0, DIM], [1, DIM], Extrapolation.CLAMP) }));
  return (
    <Animated.View style={[styles.card, { backgroundColor: palette.panel }, card]} testID="calendar-preview">
      <Tap
        onPress={onPress}
        disabled={disabled}
        accessibilityRole={disabled ? undefined : 'button'}
        accessibilityLabel={label}
        accessibilityHint={disabled ? undefined : hint}
        style={styles.open}
        testID="preview-open"
      >
        <Animated.View style={dim} testID="preview-dim">
          {children}
        </Animated.View>
      </Tap>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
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
  letterStrong: { fontWeight: '700' },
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
