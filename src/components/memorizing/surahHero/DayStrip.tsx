// "Surah as hero": the days under the page, quiet. A dot a day, five weeks at a time; a gold bar where ayahs were marked (taller for
// more), a ring where he worked on it with nothing marked, today's dot in the accent, and a run of a week or more with nothing named
// over its gap ("2 weeks off"). The weeks swipe one at a time on the UI thread; where a swipe lands the latest day with something is
// picked. A tap picks a day, a second tap opens it.

import React, { useEffect, useMemo, useRef } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '../../../context/ThemeContext';
import { formatDate, t } from '../../../i18n';
import { durationWords } from '../../../lib/insightsGaps';
import { shareTenths } from '../../../lib/memorizedAyahs';
import { amountWords } from '../../../lib/memorizing/goal';
import { barHeight, latestActive, stripBreaks, stripWeeks, type StripDay } from '../../../lib/memorizing/surahHero';
import { spokenText } from '../../../lib/passages';
import { previousIsoDay } from '../../../lib/streak';
import { SEAL_GOLD } from '../../../theme/seal';
import { typeV2 } from '../../../theme/v2';
import { ChromeText } from '../../activity/ChromeText';
import { shrinkToFit } from '../../v2/shrinkToFit';
import { dayLine } from '../../activity/MemorizationWeeks';

/** Weeks in view. */
export const SHOWN_WEEKS = 5;
const SHOWN = SHOWN_WEEKS * 7;
/** Right to left, earlier days are to the right: the finger's travel and the row's shift are multiplied by this. */
const DIR = I18nManager.isRTL ? -1 : 1;
const SPRING = { damping: 30, stiffness: 300, mass: 1, overshootClamping: true } as const;
/** The tallest bar. */
const TALL = 26;
/** Its text grows as Insights' chrome does (ChromeText), up to this. */
const TEXT_SCALE = 1.4;

/** The strip's rows for a text size: the amount over the bars, where the bars stand, the date and months under them. */
export function stripRows(fontScale: number): { line: number; base: number; under: number; height: number } {
  const line = Math.ceil(18 * Math.min(TEXT_SCALE, Math.max(1, fontScale)));
  const base = line + 4 + TALL + 6;
  return { line, base, under: base + 8, height: base + 8 + line + 2 };
}

/** How much, in words: ayahs under a page's worth, else pages to a tenth (MEM-2). */
export function stripAmount(d: StripDay): string {
  if (d.ayahs.length > 0) return d.share < 1 ? amountWords({ kind: 'ayahs', n: d.ayahs.length }) : amountWords({ kind: 'pages', n: shareTenths(d.share) });
  return d.worked ? t('activity.memorizing.workedOn') : t('activity.memorizing.weeks.nothingDay');
}

/** "Fri 4 Dec"; Today, Yesterday. */
function dayShort(day: string, today: string): string {
  if (day === today) return t('common.today');
  if (day === previousIsoDay(today)) return t('common.yesterday');
  return formatDate(new Date(`${day}T00:00:00Z`), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }, 'en-GB');
}

const monthShort = (day: string) => formatDate(new Date(`${day}T00:00:00Z`), { month: 'short', timeZone: 'UTC' }, 'en-GB');

export function DayStrip({
  days,
  today,
  width,
  back,
  picked,
  onLand,
  onPick,
  onOpenDay,
}: {
  days: readonly StripDay[];
  today: string;
  width: number;
  /** Weeks back from the latest five. */
  back: number;
  /** The day picked (its index), or none. */
  picked: number | null;
  /** A swipe landed `back` weeks back, on the latest day there with something (or none). */
  onLand: (back: number, picked: number | null) => void;
  onPick: (index: number) => void;
  onOpenDay?: (day: string) => void;
}) {
  const { palette, isDark } = useTheme();
  const { fontScale } = useWindowDimensions();
  const { line, base: BASE, under, height: STRIP_HEIGHT } = stripRows(fontScale);
  const gold = isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo;
  const n = days.length;
  const most = stripWeeks(days, SHOWN_WEEKS);
  const sw = width / SHOWN;
  const first = n - SHOWN;
  // The whole offset, in points (positive: further back); the row moves by it, nothing renders while it does.
  const pos = useSharedValue(back * 7 * sw);
  const from = useSharedValue(0);
  const step = 7 * sw;
  const winStart = first - back * 7;
  const winEnd = winStart + SHOWN - 1;
  const lo = Math.max(0, winStart - 21);
  const hi = Math.min(n - 1, winEnd + 7);
  const breaks = useMemo(() => stripBreaks(days, today), [days, today]);
  const firstActive = useMemo(() => days.findIndex((d) => d.ayahs.length > 0 || d.worked), [days]);
  const todayAt = useMemo(() => days.findIndex((d) => d.day === today), [days, today]);
  // Measured anew (the width): the row where `back` says. A landing moves it itself, by its spring.
  const backNow = useRef(back);
  backNow.current = back;
  useEffect(() => {
    pos.value = backNow.current * step;
  }, [step, pos]);

  const land = (b: number) => onLand(b, latestActive(days, first - b * 7, first - b * 7 + SHOWN - 1, today));
  const tapAt = (x: number) => {
    const i = Math.floor((x - pos.value) / sw) + first;
    if (i < 0 || i >= n || days[i].day > today) return;
    if (i === picked && (days[i].ayahs.length > 0 || days[i].worked)) onOpenDay?.(days[i].day);
    else onPick(i);
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-10, 10])
    .onBegin(() => {
      from.value = pos.value;
    })
    .onUpdate((e) => {
      const want = from.value + DIR * e.translationX;
      const max = most * step;
      pos.value = want < 0 ? want * 0.25 : want > max ? max + (want - max) * 0.25 : want;
    })
    .onEnd((e) => {
      const fling = DIR * e.velocityX * 0.08;
      const b = Math.max(0, Math.min(most, Math.round((pos.value + fling) / step)));
      pos.value = withSpring(b * step, SPRING);
      runOnJS(land)(b);
    });
  const tap = Gesture.Tap().onEnd((e) => {
    runOnJS(tapAt)(DIR === 1 ? e.x : width - e.x);
  });
  const gesture = Gesture.Exclusive(pan, tap);
  const row = useAnimatedStyle(() => ({ transform: [{ translateX: DIR * pos.value }] }));

  const x = (i: number) => (i - first + 0.5) * sw;
  const items: React.ReactNode[] = [];
  for (let i = lo; i <= hi; i++) {
    const d = days[i];
    const cx = x(i);
    const isPicked = i === picked;
    const future = d.day > today;
    const isToday = i === todayAt;
    if (d.ayahs.length > 0) {
      const h = 6 + TALL * barHeight(d);
      const w = isPicked ? 5.5 : 4;
      items.push(
        <View
          key={`b${i}`}
          style={[styles.abs, { start: cx - w / 2, top: BASE - h, width: w, height: h, borderRadius: w / 2, backgroundColor: gold, opacity: isPicked || picked == null ? 1 : 0.6 }, isPicked && styles.glow, isPicked && { shadowColor: gold }]}
          testID={`strip-bar-${d.day}`}
        />,
      );
      if (isToday) items.push(<View key={`t${i}`} style={[styles.abs, styles.todayUnder, { start: cx - 1.5, top: BASE + 4, backgroundColor: palette.primary }]} />);
    } else if (d.worked) {
      items.push(<View key={`r${i}`} style={[styles.abs, styles.ring, { start: cx - 3.5, top: BASE - 7, borderColor: isPicked ? palette.text : palette.secondary }]} testID={`strip-worked-${d.day}`} />);
    } else if (isToday) {
      items.push(<View key={`t${i}`} style={[styles.abs, styles.today, { start: cx - 3, top: BASE - 6, backgroundColor: palette.primary }]} testID="strip-today" />);
    } else {
      items.push(
        <View key={`d${i}`} style={[styles.abs, styles.dot, { start: cx - 1.5, top: BASE - 3, backgroundColor: palette.outline, opacity: future ? 0.35 : firstActive < 0 || i < firstActive ? 0.55 : 1 }]} />,
      );
    }
    // The first of a month, named under its day, unless the picked day's date is there.
    if (d.day.endsWith('-01') && !(picked != null && Math.abs(i - picked) * sw < 44)) {
      items.push(
        <ChromeText key={`m${i}`} style={[typeV2.meta, styles.abs, { top: under }, { start: cx - 2, color: palette.secondary }]} numberOfLines={1}>
          {monthShort(d.day)}
        </ChromeText>,
      );
    }
  }
  // A run of a week or more with nothing, named over its gap.
  for (const g of breaks) {
    if (g.to < lo || g.from > hi) continue;
    const mid = (x(g.from) + x(g.to)) / 2;
    const room = (g.to - g.from + 1) * sw;
    items.push(
      <ChromeText
        key={`g${g.from}`}
        {...shrinkToFit([typeV2.meta, styles.abs, styles.center, { start: mid - room / 2, width: room, top: BASE - line - 4, color: palette.secondary }])}
        numberOfLines={1}
        // Whole in the gap, however long the words (Arabic's "over 2 weeks" at the largest text on an SE).
        minimumFontScale={0.45}
        testID={`strip-break-${days[g.from].day}`}
      >
        {t('activity.memorizing.hero.off', { time: durationWords(g.days) })}
      </ChromeText>,
    );
  }
  const p = picked != null ? days[picked] : null;
  if (p && picked != null) {
    // Over and under its day, kept inside the strip at its ends (the row is `back` weeks along).
    const off = back * step;
    const cx = Math.max(60, Math.min(width - 60, x(picked) + off)) - off;
    items.push(
      <ChromeText key="amount" {...shrinkToFit([typeV2.meta, styles.abs, styles.center, styles.strong, { start: cx - 60, width: 120, top: 0, color: palette.text }])} numberOfLines={1} minimumFontScale={0.7} testID="strip-amount">
        {stripAmount(p)}
      </ChromeText>,
      <ChromeText key="date" {...shrinkToFit([typeV2.meta, styles.abs, styles.center, { top: under }, { start: cx - 60, width: 120, color: palette.secondary }])} numberOfLines={1} minimumFontScale={0.7} testID="strip-date">
        {dayShort(p.day, today)}
      </ChromeText>,
    );
  }
  // The month the view starts in, at its start, unless a month's first is named near it or the picked day's date is.
  const startDay = days[Math.max(0, winStart)];
  const named = (() => {
    for (let i = Math.max(0, winStart); i <= Math.min(n - 1, winStart + 6); i++) if (days[i].day.endsWith('-01')) return true;
    return picked != null && picked - winStart < 6;
  })();

  const next = (dir: 1 | -1) => {
    const at = picked ?? (dir === -1 ? todayAt + 1 : -1);
    for (let i = at + dir; i >= 0 && i < n && days[i].day <= today; i += dir) if (days[i].ayahs.length > 0 || days[i].worked) return i;
    return null;
  };

  return (
    <View
      style={[styles.strip, { width, height: STRIP_HEIGHT }]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={p ? spokenText(dayLine(p, today)) : t('activity.memorizing.hero.days')}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, ...(p && onOpenDay ? [{ name: 'activate' }] : [])]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate') {
          if (p) onOpenDay?.(p.day);
          return;
        }
        const i = next(e.nativeEvent.actionName === 'increment' ? 1 : -1);
        if (i != null) onPick(i);
      }}
      testID="hero-strip"
    >
      <GestureDetector gesture={gesture}>
        <View style={[styles.window, { width, height: STRIP_HEIGHT }]} collapsable={false}>
          <Animated.View style={[styles.row, row]}>{items}</Animated.View>
          {!named && startDay ? (
            <ChromeText style={[typeV2.meta, styles.abs, { top: under }, { start: 0, color: palette.secondary, backgroundColor: palette.bg }]} numberOfLines={1} testID="strip-month">
              {monthShort(startDay.day)}
            </ChromeText>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { alignSelf: 'center' },
  window: { overflow: 'hidden' },
  row: { ...StyleSheet.absoluteFillObject },
  abs: { position: 'absolute' },
  center: { textAlign: 'center' },
  strong: { fontWeight: '600' },
  dot: { width: 3, height: 3, borderRadius: 1.5 },
  ring: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1.4 },
  today: { width: 6, height: 6, borderRadius: 3 },
  todayUnder: { width: 3, height: 3, borderRadius: 1.5 },
  glow: { shadowOpacity: 0.6, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
});
