// Memorization as one line you scrub (Revisely Dev, behind the Memorization page's picker; Majd, Dec 6 2026: "can we just build all
// the mocks into dev with a toggle in settings for me to pick? it's hard to see it just from a mock itself especially when it comes to
// functionality and ease of use"). Every day since the first one with memorizing is on one line that slides under a fixed bead, 1:1
// with the finger on the UI thread: a day memorized is a hill, a break is one dashed stop, the day a surah was finished wears the
// seals' gold. The bead rides the line; the words under it are the day it stands on, and they are the only detail on the page. A
// light tick a day; the months above are all there at once and a tap goes to one. Above it Home's memorize card (the surah, how
// far, Continue), below it the foot every version has (MemorizationFoot).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Path, Polygon, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../../context/ThemeContext';
import { useApp } from '../../context/AppContext';
import { useHaptics } from '../../design/haptics';
import { useReduceMotion } from '../../design/motion';
import { useSurahSets } from '../../hooks/useSurahSets';
import { between } from '../../i18n/between';
import { forwardIcon } from '../../i18n/direction';
import { formatDay, formatNumber, t } from '../../i18n';
import { gapDates } from '../../lib/insightsGaps';
import { memorizedAyahs, shareTenths } from '../../lib/memorizedAyahs';
import { amountWords } from '../../lib/memorizing/goal';
import { hillAt, hillPoints, restingStop, scrubLine, SLOT, stopAt, stopCentre, type ScrubItem, type ScrubLine, type ScrubStop } from '../../lib/memorizing/scrubLine';
import { describeAyahs, spokenText, surahName } from '../../lib/passages';
import { pageOfAyah } from '../../lib/ayahKeys';
import { firstOpenAyah } from '../../lib/surahSets/start';
import { previousIsoDay } from '../../lib/streak';
import { usePagerGesture } from '../../navigation/PagerTabs';
import type { HomeStackParamList } from '../../navigation/MainNavigator';
import { SEAL_GOLD } from '../../theme/seal';
import { typeV2, type PaletteV2 } from '../../theme/v2';
import { ActiveSurahLine, ChooseSurahLink } from '../memorizing/HomeMemorizing';
import { pagesProgress } from '../surahSets/SurahCard';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { MemorizationFoot } from './MemorizationFoot';

// Right to left the line runs the other way, today at the left: the finger's travel and the line's shift are multiplied by this.
const DIR = I18nManager.isRTL ? -1 : 1;
/** The stage: the ground the line stands on, a full hill's height, and where the days' numbers sit. */
const STAGE = 204;
const GROUND = 150;
const HILL = 96;
const NUMBERS = 170;
/** Stops drawn in one picture: a line of a year is a few dozen small pictures, never one very wide one. */
const CHUNK = 8;
/** The days still to come, dotted past today. */
const AHEAD = 5 * SLOT;
const BEAD = 14;
const SPRING = { damping: 30, stiffness: 260, mass: 1, overshootClamping: true } as const;
const JUMP_MS = 320;
/** The least time between two ticks: a fast flick over many days still reads as ticks, not a buzz. */
const TICK_MS = 35;
/** The days' numbers grow a little with the text, no further: each has its day's width. */
const NUMBER_MAX_SCALE = 1.2;

function star(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.8 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** How much, in words: ayahs under a page's worth, else pages to a tenth (MEM-2), as the timeline says it. */
const amountOf = (ayahs: number, share: number): string =>
  share < 1 ? amountWords({ kind: 'ayahs', n: ayahs }) : amountWords({ kind: 'pages', n: shareTenths(share) });

/** "Thu 3 Dec"; Today, Yesterday. */
function dayShort(day: string, today: string): string {
  if (day === today) return t('common.today');
  if (day === previousIsoDay(today)) return t('common.yesterday');
  return formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' }, 'en-GB');
}

/** The words under the bead for a stop: how much, then when and where. `gold`: the day a surah was finished. */
export function stopWords(stop: ScrubStop, today: string): { much: string; rest: string; gold: boolean } {
  if (stop.kind === 'gap') {
    return {
      much: t('activity.memorizing.weeks.none'),
      rest: [t('activity.memorizing.scrub.off', { count: stop.days, n: formatNumber(stop.days) }), gapDates({ first: stop.first, last: stop.last, open: false, atLeast: false })].join(between()),
      gold: false,
    };
  }
  const when = dayShort(stop.day, today);
  if (stop.ayahs.length > 0) {
    const amount = amountOf(stop.ayahs.length, stop.share);
    const finished = stop.finished.length > 0;
    return {
      much: stop.day === today ? t('activity.memorizing.soFar', { amount }) : amount,
      rest: [when, finished ? t('activity.memorizing.scrub.finished', { surah: surahName(stop.finished[stop.finished.length - 1]) }) : describeAyahs(stop.ayahs, { max: 2 })].join(between()),
      gold: finished,
    };
  }
  if (stop.worked) return { much: t('activity.memorizing.workedOn'), rest: [when, t('activity.memorizing.session.nothingMarked')].join(between()), gold: false };
  return { much: t('activity.memorizing.weeks.nothingDay'), rest: when, gold: false };
}

/** A day's number under the line; the first day of a month, and the line's first day, say the month. */
function numberOf(stop: Extract<ScrubStop, { kind: 'day' }>, first: boolean): { text: string; month: boolean } {
  const d = Number(stop.day.slice(8));
  if (d === 1) return { text: formatDay(stop.day, { month: 'short' }), month: true };
  if (first) return { text: formatDay(stop.day, { day: 'numeric', month: 'short' }, 'en-GB'), month: true };
  return { text: formatNumber(d), month: false };
}

interface TapeColours {
  line: string;
  hill: string;
  ground: string;
  quiet: string;
  faint: string;
  text: string;
}

/** The line itself, drawn once: it only slides. */
const Tape = React.memo(function Tape({ line, pad, colours }: { line: ScrubLine; pad: number; colours: TapeColours }) {
  const chunks: ScrubStop[][] = [];
  for (let i = 0; i < line.stops.length; i += CHUNK) chunks.push(line.stops.slice(i, i + CHUNK));
  return (
    <>
      {chunks.map((stops, c) => {
        const x0 = stops[0].x;
        const last = stops[stops.length - 1];
        const width = last.x + last.w - x0;
        let d = `M0 ${GROUND}`;
        let dashes = '';
        for (const s of stops) {
          const x = s.x - x0;
          if (s.kind === 'gap') {
            dashes += `M${x + 8} ${GROUND}H${x + s.w - 8}`;
            d += `M${x + s.w} ${GROUND}`;
          } else if (s.height > 0) d += hillPoints(x, s.w, s.height * HILL, GROUND).replace(/^M/, 'L');
          else d += `L${x + s.w} ${GROUND}`;
        }
        return (
          <View key={x0} style={[styles.chunk, { start: pad + x0, width }]} pointerEvents="none">
            <Svg width={width} height={STAGE} style={DIR < 0 ? styles.mirrored : undefined}>
              <Defs>
                <SvgGradient id={`scrubGold${c}`} x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={SEAL_GOLD.hi} />
                  <Stop offset="0.35" stopColor={SEAL_GOLD.mid} />
                  <Stop offset="0.6" stopColor={SEAL_GOLD.lo} />
                  <Stop offset="1" stopColor={SEAL_GOLD.top} />
                </SvgGradient>
              </Defs>
              {stops.map((s) => (s.kind === 'day' && s.height > 0 ? <Path key={s.x} d={`${hillPoints(s.x - x0, s.w, s.height * HILL, GROUND)}Z`} fill={colours.hill} opacity={0.26} /> : null))}
              {dashes ? <Path d={dashes} stroke={colours.quiet} strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" fill="none" /> : null}
              <Path d={d} stroke={colours.line} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" fill="none" />
              {stops.map((s) =>
                s.kind === 'day' && s.worked && s.height === 0 ? (
                  <Circle key={s.x} cx={s.x - x0 + s.w / 2} cy={GROUND} r={3.5} fill={colours.ground} stroke={colours.line} strokeWidth={1.6} />
                ) : null,
              )}
              {stops.map((s) =>
                s.kind === 'day' && s.finished.length > 0 ? (
                  <Polygon key={s.x} points={star(s.x - x0 + s.w / 2, Math.max(12, GROUND - s.height * HILL - 22), 8)} fill={`url(#scrubGold${c})`} stroke={SEAL_GOLD.edge} strokeWidth={0.6} />
                ) : null,
              )}
            </Svg>
            {stops.map((s, i) => {
              if (s.kind === 'gap') {
                return (
                  <ChromeText
                    key={s.x}
                    style={[styles.gapWords, { start: s.x - x0, width: s.w, color: colours.quiet }]}
                    maxFontSizeMultiplier={NUMBER_MAX_SCALE}
                    numberOfLines={1}
                    testID={`scrub-gap-${s.first}`}
                  >
                    {t('activity.memorizing.scrub.off', { count: s.days, n: formatNumber(s.days) })}
                  </ChromeText>
                );
              }
              const n = numberOf(s, c === 0 && i === 0);
              return (
                <ChromeText
                  key={s.x}
                  style={[styles.number, n.month ? styles.numberMonth : null, { start: s.x - x0 + s.w / 2 - (n.month ? 33 : 22), color: n.month ? colours.text : colours.quiet }]}
                  maxFontSizeMultiplier={NUMBER_MAX_SCALE}
                  numberOfLines={1}
                  testID={`scrub-stop-${s.day}`}
                >
                  {n.text}
                </ChromeText>
              );
            })}
          </View>
        );
      })}
      {/* The days to come. */}
      <View style={[styles.chunk, { start: pad + line.total, width: AHEAD }]} pointerEvents="none">
        <Svg width={AHEAD} height={STAGE}>
          <Path d={`M8 ${GROUND}H${AHEAD}`} stroke={colours.faint} strokeWidth={2} strokeDasharray="0.1 8" strokeLinecap="round" fill="none" />
        </Svg>
      </View>
    </>
  );
});

/** The stop under the bead, drawn again in full: its hill filled, its number in the text's colour. */
function Lit({ stop, first, pad, palette }: { stop: ScrubStop; first: boolean; pad: number; palette: PaletteV2 }) {
  if (stop.kind === 'gap') {
    return (
      <View style={[styles.chunk, { start: pad + stop.x, width: stop.w }]} pointerEvents="none">
        <ChromeText style={[styles.gapWords, { start: 0, width: stop.w, color: palette.text, backgroundColor: palette.bg }]} maxFontSizeMultiplier={NUMBER_MAX_SCALE} numberOfLines={1}>
          {t('activity.memorizing.scrub.off', { count: stop.days, n: formatNumber(stop.days) })}
        </ChromeText>
      </View>
    );
  }
  const n = numberOf(stop, first);
  return (
    <View style={[styles.chunk, { start: pad + stop.x, width: stop.w }]} pointerEvents="none">
      {stop.height > 0 ? (
        <Svg width={stop.w} height={STAGE}>
          <Path d={`${hillPoints(0, stop.w, stop.height * HILL, GROUND)}Z`} fill={palette.primary} opacity={0.85} />
          <Path d={hillPoints(0, stop.w, stop.height * HILL, GROUND)} stroke={palette.accentText} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" fill="none" />
        </Svg>
      ) : null}
      <ChromeText
        style={[styles.number, styles.numberOn, n.month ? styles.numberMonth : null, { start: stop.w / 2 - (n.month ? 33 : 22), color: palette.text, backgroundColor: palette.bg }]}
        maxFontSizeMultiplier={NUMBER_MAX_SCALE}
        numberOfLines={1}
      >
        {n.text}
      </ChromeText>
    </View>
  );
}

export function MemorizationScrub({
  items,
  sessions,
  today,
  pages,
  share,
  onEditMemorized,
  onOpenDay,
}: {
  items: readonly ScrubItem[];
  sessions?: readonly { day: string }[];
  today: string;
  /** The pages memorized (a part of a page by its share) and their share of the Qur'an ("17%"). */
  pages: number;
  share: string | null;
  onEditMemorized?: () => void;
  onOpenDay?: (day: string) => void;
}) {
  const { palette, isDark } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const { width: window } = useWindowDimensions();
  const haptics = useHaptics();
  const reduceMotion = useReduceMotion();
  const pager = usePagerGesture();
  const surahSets = useSurahSets();
  const { pages: userPages } = useApp();
  const memorized = useMemo(() => memorizedAyahs(userPages), [userPages]);

  const line = useMemo(() => scrubLine(items, today, sessions, memorized), [items, today, sessions, memorized]);
  const { stops, starts, widths, heights, total, months } = line;
  const lastStop = stops.length - 1;
  const [measured, setMeasured] = useState<number | null>(null);
  const width = measured ?? window - 32;
  const pad = width / 2;

  /** The place along the line under the bead. */
  const x = useSharedValue(stopCentre(stops[lastStop]));
  const from = useSharedValue(0);
  const [at, setAt] = useState(lastStop);
  const here = Math.min(at, lastStop);
  const stop = stops[here];

  // Another line (a day marked, a new day): the bead stays on its day when the day is still there, else it goes to today.
  const held = useRef<{ line: ScrubLine; key: string }>({ line, key: '' });
  const keyOf = (s: ScrubStop) => (s.kind === 'gap' ? `g${s.first}` : s.day);
  useEffect(() => {
    if (held.current.line !== line) {
      const i = stops.findIndex((s) => keyOf(s) === held.current.key);
      const to = i >= 0 ? i : lastStop;
      cancelAnimation(x);
      x.value = stopCentre(stops[to]);
      setAt(to);
      held.current = { line, key: keyOf(stops[to]) };
    } else held.current.key = keyOf(stop);
  }, [line, stops, lastStop, stop, x]);

  const ticked = useRef(0);
  const onStop = useCallback(
    (i: number, tick: boolean) => {
      setAt(i);
      if (!tick) return;
      const now = Date.now();
      if (now - ticked.current < TICK_MS) return;
      ticked.current = now;
      haptics.selection();
    },
    [haptics],
  );
  /** 1 while the line glides to a stop that was tapped: the words are that stop's already, and the days passed don't tick. */
  const gliding = useSharedValue(0);
  useAnimatedReaction(
    () => stopAt(x.value, starts),
    (i, was) => {
      if (was !== null && i !== was && gliding.value === 0) runOnJS(onStop)(i, true);
    },
    [starts, onStop],
  );

  /** To a stop, from a tap: a month, Today, VoiceOver. The words change at once; the line glides there. */
  const jump = useCallback(
    (i: number) => {
      const to = Math.max(0, Math.min(lastStop, i));
      onStop(to, false);
      cancelAnimation(x);
      gliding.value = 1;
      x.value = withTiming(stopCentre(stops[to]), { duration: reduceMotion ? 0 : JUMP_MS }, () => {
        gliding.value = 0;
      });
    },
    [lastStop, stops, reduceMotion, x, gliding, onStop],
  );

  const gesture = useMemo(() => {
    const lo = starts[0] + widths[0] / 2;
    const hi = starts[lastStop] + widths[lastStop] / 2;
    const band = (v: number) => {
      'worklet';
      return v < lo ? lo - (lo - v) * 0.3 : v > hi ? hi + (v - hi) * 0.3 : v;
    };
    const pan = Gesture.Pan()
      .activeOffsetX([-10, 10])
      .failOffsetY([-12, 12])
      .onStart(() => {
        cancelAnimation(x);
        gliding.value = 0;
        from.value = x.value;
      })
      .onUpdate((e) => {
        x.value = band(from.value - DIR * e.translationX);
      })
      .onEnd((e) => {
        const velocity = -DIR * e.velocityX;
        const i = restingStop(band(from.value - DIR * e.translationX), velocity, starts, total);
        x.value = withSpring(starts[i] + widths[i] / 2, { ...SPRING, velocity });
      })
      .withTestId('scrub-pan');
    // A tap on a day brings it under the bead.
    const tap = Gesture.Tap()
      .maxDistance(8)
      .onEnd((e, ok) => {
        if (!ok) return;
        const i = stopAt(Math.min(total - 1, Math.max(0, x.value + DIR * (e.x - pad))), starts);
        runOnJS(onStop)(i, false);
        gliding.value = 1;
        x.value = withTiming(starts[i] + widths[i] / 2, { duration: reduceMotion ? 0 : JUMP_MS }, () => {
          gliding.value = 0;
        });
      })
      .withTestId('scrub-tap');
    // The tab pager has the rest of the page, and waits for this one on the line (TAB-2).
    return Gesture.Exclusive(pager ? pan.blocksExternalGesture(pager) : pan, tap);
  }, [starts, widths, total, lastStop, pad, reduceMotion, pager, x, from, gliding, onStop]);

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: -DIR * x.value }] }));
  const bead = useAnimatedStyle(() => ({ transform: [{ translateY: GROUND - HILL * hillAt(x.value, starts, widths, heights) - BEAD / 2 }] }));

  const colours = useMemo<TapeColours>(
    () => ({ line: palette.accentText, hill: palette.primary, ground: palette.bg, quiet: palette.secondary, faint: palette.outline, text: palette.text }),
    [palette],
  );
  const words = stopWords(stop, today);
  const opens = stop.kind === 'day' && (stop.ayahs.length > 0 || stop.worked) && !!onOpenDay;
  const month = (stop.kind === 'gap' ? stop.last : stop.day).slice(0, 7);
  const thisYear = today.slice(0, 4);
  const monthName = (key: string) =>
    formatDay(`${key}-01`, key.slice(0, 4) === thisYear ? { month: months.length > 4 ? 'short' : 'long' } : { month: 'short', year: '2-digit' });

  // The months: the one under the bead is brought into view.
  const monthsRow = useRef<ScrollView>(null);
  const monthAt = useRef(new Map<string, number>());
  useEffect(() => {
    const mx = monthAt.current.get(month);
    if (mx != null) monthsRow.current?.scrollTo({ x: Math.max(0, mx - 60), animated: !reduceMotion });
  }, [month, reduceMotion]);

  const cur = surahSets.on ? surahSets.model.current : null;
  const progress = cur ? pagesProgress(cur.memorized, cur.pages) : null;
  const glow = words.gold ? SEAL_GOLD.mid : palette.primary;
  const clear = `${palette.bg}00`;

  return (
    <View testID="memorization-scrub">
      {/* The surah being memorized: Home's card, its name opening Your surahs, Continue the memorizing page where he stopped. */}
      {cur && progress ? (
        <ActiveSurahLine
          style={styles.firstCard}
          active={{
            name: surahName(cur.surah),
            progress: t('surahSets.card.ofPages', { count: progress.count, done: progress.done, total: progress.total }),
            fraction: progress.fraction,
            onOpen: () => navigation.navigate('SurahSets'),
            onContinue: () => navigation.navigate('QuranReader', { pageNumber: pageOfAyah(firstOpenAyah(cur.surah, new Set(memorized))), memorizing: true }),
          }}
        />
      ) : surahSets.on ? (
        <ChooseSurahLink onPress={() => navigation.navigate('SurahSets', { choose: true })} />
      ) : null}

      {/* The months, all at once; a tap goes to one. Today, once the bead has left it. */}
      <View style={styles.months}>
        <ScrollView ref={monthsRow} horizontal showsHorizontalScrollIndicator={false} style={styles.grow} contentContainerStyle={styles.monthsIn} testID="scrub-months">
          {months.map((m) => (
            <Tap
              key={m.key}
              onPress={() => jump(m.stop)}
              onLayout={(e) => monthAt.current.set(m.key, e.nativeEvent.layout.x)}
              accessibilityRole="button"
              accessibilityState={{ selected: m.key === month }}
              accessibilityLabel={formatDay(`${m.key}-01`, { month: 'long', year: 'numeric' })}
              style={styles.month}
              testID={`scrub-month-${m.key}`}
            >
              <ChromeText style={[typeV2.name, { color: m.key === month ? palette.text : palette.secondary }]}>{monthName(m.key)}</ChromeText>
            </Tap>
          ))}
        </ScrollView>
        {here < lastStop ? (
          <Tap onPress={() => jump(lastStop)} accessibilityRole="button" style={styles.month} testID="scrub-today">
            <ChromeText style={[typeV2.name, { color: palette.link }]}>{t('common.today')}</ChromeText>
          </Tap>
        ) : null}
      </View>

      {/* The line: it slides under the bead, which rides it. */}
      <GestureDetector gesture={gesture}>
        <View
          style={styles.stage}
          onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('activity.memorizing.scrub.line')}
          accessibilityValue={{ text: spokenText(`${words.much}, ${words.rest}`) }}
          accessibilityActions={[
            ...(here > 0 ? [{ name: 'decrement', label: t('activity.memorizing.scrub.earlier') }] : []),
            ...(here < lastStop ? [{ name: 'increment', label: t('activity.memorizing.scrub.later') }] : []),
          ]}
          onAccessibilityAction={(e) => jump(e.nativeEvent.actionName === 'decrement' ? here - 1 : here + 1)}
          testID="scrub-stage"
        >
          <Animated.View style={[styles.row, { width: total + 2 * pad + AHEAD }, row]}>
            <Tape line={line} pad={pad} colours={colours} />
            <Lit stop={stop} first={here === 0} pad={pad} palette={palette} />
          </Animated.View>
          {/* The line fades out at either edge. A gradient isn't turned right to left, so there its ends are. */}
          <LinearGradient colors={DIR > 0 ? [palette.bg, clear] : [clear, palette.bg]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.fade, styles.fadeStart]} pointerEvents="none" />
          <LinearGradient colors={DIR > 0 ? [clear, palette.bg] : [palette.bg, clear]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.fade, styles.fadeEnd]} pointerEvents="none" />
          <View style={[styles.needle, { start: pad - 0.5, backgroundColor: palette.outline }]} pointerEvents="none" />
          <Animated.View style={[styles.beadBox, { start: pad - BEAD / 2 - 4 }, bead]} pointerEvents="none">
            <View style={[styles.halo, { backgroundColor: glow, shadowColor: glow }]} />
            <View style={[styles.bead, { backgroundColor: palette.text }]} />
          </Animated.View>
        </View>
      </GestureDetector>

      {/* The one detail: how much, then when and where. A day with something opens. */}
      <Tap
        onPress={() => stop.kind === 'day' && onOpenDay?.(stop.day)}
        disabled={!opens}
        accessibilityRole={opens ? 'button' : 'text'}
        accessibilityHint={opens ? t('activity.insights.opensDay') : undefined}
        style={styles.detail}
        testID="scrub-detail"
      >
        <ChromeText style={[typeV2.title, styles.centre, { color: palette.text }]} testID="scrub-much">
          {words.much}
        </ChromeText>
        <View style={styles.rest}>
          <ChromeText style={[typeV2.body, styles.centre, styles.shrink, { color: words.gold ? (isDark ? SEAL_GOLD.mid : SEAL_GOLD.nextOnLight) : palette.secondary }]} testID="scrub-rest">
            {words.rest}
          </ChromeText>
          {opens ? <Ionicons name={forwardIcon()} size={14} color={palette.secondary} /> : null}
        </View>
      </Tap>

      {/* The foot, as every version has it: what is memorized in all, the seals and ✎. */}
      <View style={[styles.foot, { borderTopColor: palette.separator }]}>
        <MemorizationFoot pages={pages} share={share} onEditMemorized={onEditMemorized} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  centre: { textAlign: 'center' },
  firstCard: { marginTop: 0 },
  months: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  monthsIn: { gap: 18, alignItems: 'center' },
  month: { minHeight: 44, justifyContent: 'center' },
  stage: { height: STAGE, overflow: 'hidden' },
  row: { position: 'absolute', top: 0, start: 0, height: STAGE },
  chunk: { position: 'absolute', top: 0, height: STAGE },
  mirrored: { transform: [{ scaleX: -1 }] },
  number: { position: 'absolute', top: NUMBERS, width: 44, textAlign: 'center', fontSize: 12, lineHeight: 16, fontVariant: ['tabular-nums'] },
  numberMonth: { width: 66, fontWeight: '600' },
  numberOn: { fontWeight: '700' },
  gapWords: { position: 'absolute', top: GROUND - 28, textAlign: 'center', fontSize: 12, lineHeight: 16 },
  fade: { position: 'absolute', top: 0, bottom: 0, width: 48 },
  fadeStart: { start: 0 },
  fadeEnd: { end: 0 },
  needle: { position: 'absolute', top: 8, width: 1, height: GROUND + 6, opacity: 0.8 },
  beadBox: { position: 'absolute', top: -4, width: BEAD + 8, height: BEAD + 8, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: BEAD + 8, height: BEAD + 8, borderRadius: (BEAD + 8) / 2, opacity: 0.4, shadowOpacity: 0.9, shadowRadius: 9, shadowOffset: { width: 0, height: 0 } },
  bead: { width: BEAD, height: BEAD, borderRadius: BEAD / 2 },
  detail: { alignItems: 'center', minHeight: 64, paddingTop: 8, paddingHorizontal: 8 },
  rest: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 4, alignSelf: 'stretch' },
  foot: { marginTop: 4, borderTopWidth: StyleSheet.hairlineWidth },
});
