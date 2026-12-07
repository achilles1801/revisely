// Consistency, "Week rings" (BEHAVIOUR.md ACT-70, Revisely Dev; one of the versions Settings › Testing › Consistency picks, ACT-69).
// Majd, Dec 7 2026: "idek what 2 of 2 days even means that's so confusing -- like is that just my revision streak? the charts are
// all ugly and extremely hard to make sense of like there's 29 then next to it a 6 like who's gonna sit there and figure out what
// days those were".
//
// One drawing: this week as a ring of its seven days, each day revised filled, its letters around it, today's in the accent; how
// many days in its middle. Under it, in plain words, the days in a row (or when he last revised) and the days he has most weeks. Then
// the weeks before as small rings in one row, months under them, never a number that could be read as a day: a tap shows that week
// in the big ring. A day on the big ring opens it. Revising and Reading draw the same way; Full cycles is the page it was.

import React, { useMemo, useState } from 'react';
import { I18nManager, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { formatDate, formatNumber, t, weekdayLetters } from '../../i18n';
import { formatDayLong } from '../../lib/activityFormat';
import { arcMiddle, inARow, lastDone, ringWeeks, usualWeek, weeksFor, type RingDay, type RingWeek } from '../../lib/consistencyRings';
import type { ConsistencyKind } from '../../lib/consistencyView';
import { daysBetween } from '../../lib/dayKeys';
import { dayAndMonth } from '../../lib/insightsRange';
import { durationWords } from '../../lib/insightsGaps';
import { typeV2 } from '../../theme/v2';
import { PillTabs } from '../v2/PillTabs';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { Cycles } from './ConsistencyPage';
import { InsightsWaiting } from './InsightsWaiting';
import type { InsightsData } from './InsightsView';

/** The big ring's stroke, the space between its days (degrees), and the small rings' size and stroke. */
const STROKE = 14;
const GAP = 7;
const SMALL = 30;
const SMALL_STROKE = 4;
/** Chrome text grows this far with Dynamic Type; the ring's own size is set by the screen. */
const MAX_SCALE = 1.4;

/** A point on a circle, `deg` clockwise from the top. */
function at(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

/** A day's arc: centred on its place, short of its neighbours by the gap and the round ends. */
function arcPath(cx: number, cy: number, r: number, middle: number, stroke: number): string {
  const ends = (stroke / 2 / r) * (180 / Math.PI);
  const half = Math.max(1, 180 / 7 - GAP / 2 - ends);
  const [x0, y0] = at(cx, cy, r, middle - half);
  const [x1, y1] = at(cx, cy, r, middle + half);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function ConsistencyRings({ data, onOpenDay }: { data: InsightsData; onOpenDay?: (day: string) => void }) {
  const [kind, setKind] = useState<ConsistencyKind>('revising');
  return (
    <View testID="consistency-rings-page">
      <View style={styles.kinds}>
        <PillTabs
          tone="ink"
          stretch
          wraps
          options={[
            { value: 'revising', label: t('activity.consistency.revising') },
            { value: 'cycles', label: t('activity.consistency.cycles') },
            { value: 'reading', label: t('activity.consistency.reading') },
          ]}
          value={kind}
          onChange={setKind}
          testID="consistency-kinds"
        />
      </View>
      {kind === 'cycles' ? (
        data.cyclesWaiting ? (
          <InsightsWaiting why={data.cyclesWaiting} />
        ) : (
          <Cycles data={data} />
        )
      ) : (
        <Rings key={kind} data={data} kind={kind} onOpenDay={onOpenDay} />
      )}
    </View>
  );
}

function Rings({ data, kind, onOpenDay }: { data: InsightsData; kind: 'revising' | 'reading'; onOpenDay?: (day: string) => void }) {
  const { palette } = useTheme();
  const { width: window } = useWindowDimensions();
  const revising = kind === 'revising';
  const items = revising ? data.revised : data.read;
  const done = useMemo(() => new Set(items.map((i) => i.day)), [items]);
  // The days before the first one counted aren't missed (ACT-31): from the first revision, or the first reading.
  const from = useMemo(() => {
    const first = revising ? data.revisedFrom : [...done].sort()[0];
    return (first ?? data.firstDay ?? null)?.slice(0, 10) ?? null;
  }, [revising, data.revisedFrom, data.firstDay, done]);
  const weeks = useMemo(() => ringWeeks(done, data.today, from, weeksFor(data.range ?? 30)), [done, data.today, from, data.range]);
  const [picked, setPicked] = useState<string | null>(null);
  const shown = weeks.find((w) => w.start === picked) ?? weeks[weeks.length - 1];
  const fill = revising ? palette.done : palette.primary;

  // In plain words: the days in a row, or when he last did it; then the days he has most weeks, or since when.
  const row = inARow(done, data.today);
  const last = lastDone(done, data.today);
  const ago = last ? daysBetween(last, data.today) : null;
  const streakLine =
    row >= 2
      ? t('activity.consistency.rings.inARow', { count: row, n: formatNumber(row) })
      : last === data.today
        ? t(revising ? 'activity.consistency.rings.revisedToday' : 'activity.consistency.rings.readToday')
        : ago === 1
          ? t(revising ? 'activity.consistency.rings.revisedYesterday' : 'activity.consistency.rings.readYesterday')
          : ago != null
            ? t(revising ? 'activity.consistency.rings.lastRevised' : 'activity.consistency.rings.lastRead', { time: durationWords(ago) })
            : t(revising ? 'activity.consistency.rings.nothingRevised' : 'activity.consistency.rings.nothingRead');
  const usual = usualWeek(weeks);
  const usualLine =
    usual != null && usual > 0
      ? t('activity.consistency.rings.usual', { count: usual, n: formatNumber(usual) })
      : from && last
        ? t('activity.consistency.since', { day: dayAndMonth(from) })
        : null;

  const size = Math.max(170, Math.min(232, Math.round((window - 32) * 0.56)));
  return (
    <View style={styles.page} testID={`consistency-rings-${kind}`}>
      <ChromeText style={[typeV2.name, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE} numberOfLines={1} testID="rings-week-name">
        {shown.current ? t('activity.consistency.rings.thisWeek') : t('activity.consistency.rings.weekOf', { day: dayAndMonth(shown.start) })}
      </ChromeText>
      <BigRing week={shown} today={data.today} size={size} fill={fill} revising={revising} onOpenDay={onOpenDay} />
      <ChromeText style={[typeV2.barTitle, styles.center, styles.line, { color: palette.text }]} maxFontSizeMultiplier={MAX_SCALE} testID="rings-streak">
        {streakLine}
      </ChromeText>
      {usualLine ? (
        <ChromeText style={[typeV2.body, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE} testID="rings-usual">
          {usualLine}
        </ChromeText>
      ) : null}
      {weeks.length > 1 ? (
        <WeeksRow weeks={weeks} shown={shown.start} fill={fill} revising={revising} onPick={(w) => setPicked(w.current ? null : w.start)} />
      ) : null}
    </View>
  );
}

/** A week as one ring: its seven days around it, its letters outside, how many days in its middle. A day done opens it. */
function BigRing({
  week,
  today,
  size,
  fill,
  revising,
  onOpenDay,
}: {
  week: RingWeek;
  today: string;
  size: number;
  fill: string;
  revising: boolean;
  onOpenDay?: (day: string) => void;
}) {
  const { palette } = useTheme();
  const rtl = I18nManager.isRTL;
  const room = 30;
  const box = size + 2 * room;
  const c = box / 2;
  const r = size / 2 - STROKE / 2;
  const letters = weekdayLetters();
  const colour = (s: RingDay) => (s === 'done' ? fill : palette.track);
  return (
    <View style={[styles.ring, { width: box, height: box }]} testID="rings-big">
      <Svg width={box} height={box} style={StyleSheet.absoluteFill} pointerEvents="none">
        {week.days.map((d, i) => {
          const s = week.states[i];
          const isToday = d === today;
          return (
            <React.Fragment key={d}>
              <Path
                d={arcPath(c, c, r, arcMiddle(i, rtl), STROKE)}
                stroke={colour(s)}
                strokeOpacity={s === 'later' || s === 'before' ? 0.35 : 1}
                strokeWidth={STROKE}
                strokeLinecap="round"
                fill="none"
              />
              {isToday && s !== 'done' ? (
                // Today, still to do: the accent around its arc.
                <Path d={arcPath(c, c, r, arcMiddle(i, rtl), STROKE)} stroke={palette.accentText} strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" fill="none" />
              ) : null}
            </React.Fragment>
          );
        })}
      </Svg>
      {/* Each day's letter outside its arc, today's in the accent; the place is a button where the day has something. */}
      {week.days.map((d, i) => {
        const [x, y] = at(c, c, r + STROKE / 2 + 15, arcMiddle(i, rtl));
        const s = week.states[i];
        const isToday = d === today;
        const said = t(
          s === 'done'
            ? revising
              ? 'activity.consistency.rings.dayRevised'
              : 'activity.consistency.rings.dayRead'
            : s === 'later'
              ? 'activity.consistency.rings.dayLater'
              : s === 'before'
                ? 'activity.consistency.rings.dayBefore'
                : revising
                  ? 'activity.consistency.rings.dayNotRevised'
                  : 'activity.consistency.rings.dayNotRead',
          { day: isToday ? t('common.today') : formatDayLong(d) },
        );
        const letter = (
          <ChromeText
            style={[styles.letter, { color: isToday ? palette.accentText : palette.secondary }, isToday && styles.letterToday]}
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
          >
            {letters[i]}
          </ChromeText>
        );
        const place = { left: x - 20, top: y - 20 };
        return s === 'done' && onOpenDay ? (
          <Tap key={d} onPress={() => onOpenDay(d)} accessibilityRole="button" accessibilityLabel={said} style={[styles.dayHit, place]} testID={`rings-day-${d}`}>
            {letter}
          </Tap>
        ) : (
          <View key={d} accessible accessibilityLabel={said} style={[styles.dayHit, place]} testID={`rings-day-${d}`}>
            {letter}
          </View>
        );
      })}
      <View style={styles.middle} pointerEvents="none">
        <ChromeText style={[styles.count, { color: palette.text }]} maxFontSizeMultiplier={1.2} testID="rings-count">
          {formatNumber(week.done)}
        </ChromeText>
        <ChromeText style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE} testID="rings-unit">
          {t('activity.consistency.rings.days', { count: week.done })}
        </ChromeText>
      </View>
    </View>
  );
}

/** The weeks, oldest first, as small rings in one row that scrolls back; a month's name under its first week. */
function WeeksRow({ weeks, shown, fill, revising, onPick }: { weeks: RingWeek[]; shown: string; fill: string; revising: boolean; onPick: (w: RingWeek) => void }) {
  const { palette } = useTheme();
  const rtl = I18nManager.isRTL;
  const scroll = React.useRef<ScrollView>(null);
  const c = SMALL / 2;
  const r = SMALL / 2 - SMALL_STROKE / 2;
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.weeks}
      onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      style={styles.weeksBox}
      testID="rings-weeks"
    >
      {weeks.map((w, i) => {
        const month = i === 0 || w.start.slice(0, 7) !== weeks[i - 1].start.slice(0, 7) ? formatDate(new Date(`${w.start}T00:00:00Z`), { month: 'short', timeZone: 'UTC' }) : '';
        const picked = w.start === shown;
        return (
          <Tap
            key={w.start}
            onPress={() => onPick(w)}
            accessibilityRole="button"
            accessibilityState={{ selected: picked }}
            accessibilityLabel={t(revising ? 'activity.consistency.rings.weekRevised' : 'activity.consistency.rings.weekRead', {
              week: w.current ? t('activity.consistency.rings.thisWeek') : t('activity.consistency.rings.weekOf', { day: dayAndMonth(w.start) }),
              count: w.done,
              n: formatNumber(w.done),
            })}
            style={styles.week}
            testID={`rings-week-${w.start}`}
          >
            <View style={[styles.weekRing, picked && { borderColor: palette.text }]}>
              <Svg width={SMALL} height={SMALL} pointerEvents="none">
                {w.days.map((d, k) => (
                  <Path
                    key={d}
                    d={arcPath(c, c, r, arcMiddle(k, rtl), SMALL_STROKE)}
                    stroke={w.states[k] === 'done' ? fill : palette.track}
                    strokeOpacity={w.states[k] === 'later' || w.states[k] === 'before' ? 0.35 : 1}
                    strokeWidth={SMALL_STROKE}
                    strokeLinecap="round"
                    fill="none"
                  />
                ))}
              </Svg>
            </View>
            <ChromeText style={[styles.month, { color: picked ? palette.text : palette.secondary }]} maxFontSizeMultiplier={1.2} numberOfLines={1}>
              {month || ' '}
            </ChromeText>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  kinds: { marginBottom: 18 },
  page: { alignItems: 'center' },
  center: { textAlign: 'center' },
  line: { marginTop: 6 },
  ring: { marginVertical: 4 },
  middle: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: 52, lineHeight: 60, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  dayHit: { position: 'absolute', width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  letter: { fontSize: 13, lineHeight: 17, fontWeight: '500' },
  letterToday: { fontWeight: '800' },
  weeksBox: { alignSelf: 'stretch', marginTop: 22 },
  weeks: { flexGrow: 1, justifyContent: 'center', gap: 10, paddingHorizontal: 4 },
  week: { alignItems: 'center', gap: 4 },
  weekRing: { padding: 3, borderRadius: SMALL, borderWidth: 1.5, borderColor: 'transparent' },
  month: { fontSize: 11, lineHeight: 14 },
});
