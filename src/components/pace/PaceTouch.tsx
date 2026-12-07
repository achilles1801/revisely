// Pace, "Touch to ask" (BEHAVIOUR.md ACT-67, Revisely Dev, a choice of Settings › Testing › Pace; Majd, Dec 6 2026: "i rly just wanna how
// long it takes me to x on y thing in a simple manner"). One drawing: the Qur'an as a bow (lib/pace/bow), what they have memorized thick
// on it, solid where time was kept, faint where it never was. A finger on it asks about the surah or juz under it, and the answer is in
// the bow's middle, in place. A tap in the middle goes back to all they have. Every number is lib/pace's, as Current's page has it.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { formatNumber, t } from '../../i18n';
import type { PartCut } from '../../lib/howLong/parts';
import { TIME_KINDS, type TimeKind } from '../../lib/howLong/times';
import { anyOf, keptIn, opening, things, type Thing } from '../../lib/pace/answer';
import { touchAnswer } from '../../lib/pace/touch';
import { along, arcPath, bowLayout, onBow, pageAt, partAt, partPages, runs } from '../../lib/pace/bow';
import { periodOf, periods } from '../../lib/pace/periods';
import { clockWords, minutesWords, saidOf, shortTime, spokenLine, thingWords, title, under } from '../../lib/pace/words';
import { surahName } from '../../lib/passages';
import { layoutV2, typeV2 } from '../../theme/v2';
import { ChromeText } from '../activity/ChromeText';
import { shrinkToFit } from '../v2/shrinkToFit';
import { FindSheet, type FindItem } from '../activity/FindSheet';
import { Tap } from '../v2/Tap';
import type { PaceData } from './PacePage';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const KIND_WORDS: Record<TimeKind, 'pace.revising' | 'pace.reading' | 'pace.memorizing'> = { revise: 'pace.revising', read: 'pace.reading', memorize: 'pace.memorizing' };
/** The middle's words grow with the text size, to a point: the bow's middle is their room. */
const MIDDLE_MAX = 1.4;

export function PaceTouch({ sources, today, from, memorized, partial, plan, counted, finding = false, onFound }: PaceData & { finding?: boolean; onFound?: () => void }) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const rtl = I18nManager.isRTL;
  const { width } = useWindowDimensions();
  const bow = useMemo(() => bowLayout(width - 2 * layoutV2.gutter), [width]);
  const period = useMemo(() => periodOf(periods(today, from), '3m'), [today, from]);
  const kinds = useMemo(() => TIME_KINDS.filter((k) => anyOf(keptIn(sources, k, period, memorized, partial).days, k)), [sources, period, memorized, partial]);
  const [kind, setKind] = useState<TimeKind>(kinds[0] ?? 'revise');
  const shown = kinds.includes(kind) ? kind : (kinds[0] ?? 'revise');
  const kept = useMemo(() => keptIn(sources, shown, period, memorized, partial), [sources, shown, period, memorized, partial]);
  const can = useMemo(() => things(kept, plan), [kept, plan]);
  const [cut, setCut] = useState<PartCut>('surah');
  // The gesture's callbacks read what is chosen now, whenever they were made.
  const cutNow = useRef(cut);
  cutNow.current = cut;
  const [asked, setAsked] = useState<Thing | null>(null);
  const resting: Thing = can.all ? { of: 'all' } : opening(kept, plan, null);
  const thing = asked ?? resting;
  // A surah or juz answers once any of it has time (lib/pace/touch): about, from how many of its pages were timed.
  const a = useMemo(() => touchAnswer(kept, thing, plan), [kept, thing, plan]);
  const memorizedSet = useMemo(() => new Set(memorized), [memorized]);
  const timedSet = useMemo(() => new Set(kept.list.flatMap((s) => [...s.pages])), [kept]);
  const drawn = useMemo(() => runs(memorizedSet, timedSet), [memorizedSet, timedSet]);

  // The knob follows the finger on the UI thread; what is asked changes only when the part under it does.
  const knob = useSharedValue(-1);
  // Whether the finger came down on the bow: only then does it ask, and follow the bow wherever it slides. A finger in the middle, or on
  // the words under it, asks nothing (a tap there goes back to all they have).
  const onTheBow = useSharedValue(false);
  const lastPart = useRef<string | null>(null);
  // The page under the knob, so that Surah or Juz asks again about what is under it.
  const knobPage = useRef<number | null>(null);
  const askAt = (page: number, cutNow: PartCut) => {
    const n = partAt(page, cutNow, kept.partial);
    const key = `${cutNow}:${n}`;
    if (key === lastPart.current) return;
    lastPart.current = key;
    haptics.selection();
    setAsked({ of: cutNow, n });
  };
  const toRest = () => {
    lastPart.current = null;
    knobPage.current = null;
    knob.value = -1;
    setAsked(null);
  };
  // Another kind: the next touch ticks again (Surah or Juz asks again by itself, chooseCut).
  useEffect(() => {
    lastPart.current = null;
  }, [shown]);
  const geo = { cx: bow.cx, cy: bow.cy, r: bow.r, rtl };
  const pan = Gesture.Pan()
    .withTestId('pace-touch-pan')
    .minDistance(0)
    .onBegin((e) => {
      'worklet';
      onTheBow.value = nearBow(geo, e.x, e.y);
      if (!onTheBow.value) return;
      knob.value = touchT(geo, e.x, e.y);
      runOnJS(askFromTouch)(e.x, e.y);
    })
    .onUpdate((e) => {
      'worklet';
      if (!onTheBow.value) return;
      knob.value = touchT(geo, e.x, e.y);
      runOnJS(askFromTouch)(e.x, e.y);
    })
    .onFinalize(() => {
      'worklet';
      onTheBow.value = false;
    });
  function askFromTouch(x: number, y: number) {
    knobPage.current = pageAt(bow, x, y, rtl);
    askAt(knobPage.current, cutNow.current);
  }
  const chooseCut = (c: PartCut) => {
    cutNow.current = c;
    setCut(c);
    if (asked && knobPage.current != null) askAt(knobPage.current, c);
  };
  // A tap, not a drag (a finger that moves more than 10 pt is the pan's).
  const tap = Gesture.Tap()
    .withTestId('pace-touch-tap')
    .maxDistance(10)
    .onEnd((e) => {
      'worklet';
      runOnJS(tapAt)(e.x, e.y);
    });
  function tapAt(x: number, y: number) {
    if (onBow(bow, x, y)) askFromTouch(x, y);
    else toRest();
  }
  const knobProps = useAnimatedProps(() => {
    const at = knob.value < 0 ? null : bowPoint(geo, knob.value);
    return { cx: at ? at.x : -100, cy: at ? at.y : -100, opacity: at ? 1 : 0 };
  });

  const items: FindItem[] = useMemo(
    () =>
      [...can.juz.map((n) => ({ of: 'juz' as const, n })), ...[...can.surah].sort((x, y) => x - y).map((n) => ({ of: 'surah' as const, n }))].map(({ of, n }) => {
        const p = touchAnswer(kept, { of, n }, plan);
        const name = of === 'juz' ? t('common.juzN', { n: formatNumber(n) }) : surahName(n);
        return { of, number: n, name, value: shortTime(p), label: `${name}, ${minutesWords(saidOf(p))}` };
      }),
    [can, kept, plan],
  );
  const pick = (of: PartCut, n: number) => {
    lastPart.current = `${of}:${n}`;
    const { first, last } = partPages(of, n);
    knobPage.current = Math.floor((first + last) / 2);
    knob.value = along((first + last - 1) / 2);
    setCut(of);
    setAsked({ of, n });
  };

  if (kinds.length === 0) {
    return (
      <View style={styles.empty} testID="pace-touch">
        <ChromeText style={[typeV2.title, { color: palette.text }]}>{t('pace.empty')}</ChromeText>
        <ChromeText style={[typeV2.body, styles.emptyLine, { color: palette.secondary }]} testID="pace-touch-empty-line">
          {counted ? t('pace.emptyLine') : t('howLong.notCounted')}
        </ChromeText>
      </View>
    );
  }

  const part = thing.of === 'juz' || thing.of === 'surah' ? partPages(thing.of, thing.n) : null;
  const time = a.minutes == null ? null : clockWords(a);
  const lines = title(shown, thing, a, plan).map(spokenLine);
  const below = a.fromSome
    ? [t('pace.touch.fromSome', { timed: formatNumber(Math.max(1, Math.round(a.fromSome.timed))), count: Math.max(1, Math.round(a.fromSome.have)), have: formatNumber(Math.max(1, Math.round(a.fromSome.have))) })]
    : under(thing, a, { period, today, plan, rate: plan?.perDay ?? 1 }).map(spokenLine);
  const middle = [lines.join(' '), time ? `${time.hours ?? ''} ${time.minutes ?? ''} ${time.unit ?? ''}`.trim() : '', ...below].filter(Boolean).join('. ');

  return (
    <View style={styles.page} testID="pace-touch">
      {/* Side by side, so the pan never takes a tap from the middle (Exclusive let it, on a phone: the tap never went back). */}
      <GestureDetector gesture={Gesture.Simultaneous(pan, tap)}>
        {/* The middle's words are in the page's flow, under the bow's top: at a large text size the box grows to hold them, and the hint
            and the choices move down, never under them. */}
        <View
          style={{ width: bow.width, minHeight: bow.height, paddingTop: bow.cy - bow.r * 0.62, alignItems: 'center' }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={middle}
          testID="pace-touch-bow"
        >
          <Svg width={bow.width} height={bow.height} style={styles.drawing}>
            {drawn.map((run) => (
              <Path
                key={`${run.first}-${run.ink}`}
                d={arcPath(bow, run.first, run.last, rtl)}
                stroke={run.ink === 'none' ? palette.separator : palette.accentText}
                strokeOpacity={run.ink === 'faint' ? 0.3 : 1}
                strokeWidth={run.ink === 'none' ? 2 : bow.stroke}
                strokeLinecap="butt"
                fill="none"
                testID={`pace-touch-run-${run.ink}-${run.first}`}
              />
            ))}
            {part ? (
              <Path d={arcPath(bow, part.first, part.last, rtl)} stroke={palette.text} strokeWidth={bow.stroke + 6} strokeLinecap="round" fill="none" testID="pace-touch-part" />
            ) : null}
            <AnimatedCircle animatedProps={knobProps} r={bow.stroke / 2 + 7} fill={palette.bg} stroke={palette.text} strokeWidth={3} />
          </Svg>
          <View style={[styles.middle, { width: bow.r * 1.56 }]} pointerEvents="none" testID="pace-touch-middle">
            {time ? (
              // Its line is kept when it isn't "about", so the number stays where it is, clear of the bow.
              <ChromeText style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={MIDDLE_MAX} testID={a.about ? 'pace-touch-about' : 'pace-touch-about-room'}>
                {a.about ? t('pace.touch.about') : ' '}
              </ChromeText>
            ) : null}
            {time ? (
              <ChromeText
                {...shrinkToFit([styles.figure, typeV2.numeral, { color: palette.text }])}
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                minimumFontScale={0.6}
                testID="pace-touch-time"
              >
                {time.hours ? `${time.hours}${t('pace.h')}${time.minutes ? ` ${time.minutes}${t('pace.m')}` : ''}` : `${time.minutes} ${time.unit}`}
              </ChromeText>
            ) : null}
            <ChromeText style={[typeV2.name, styles.center, { color: palette.text }]} maxFontSizeMultiplier={MIDDLE_MAX} testID="pace-touch-question">
              {time ? `${t(KIND_WORDS[shown])} ${thingWords(thing, plan)}` : lines.join(' ')}
            </ChromeText>
            <ChromeText style={[typeV2.meta, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={MIDDLE_MAX} testID="pace-touch-from">
              {below.join('\n')}
            </ChromeText>
          </View>
        </View>
      </GestureDetector>
      <ChromeText style={[typeV2.meta, styles.center, { color: palette.secondary }]} maxFontSizeMultiplier={MIDDLE_MAX} testID="pace-touch-hint">
        {asked ? t('pace.touch.back') : t('pace.touch.hint')}
      </ChromeText>
      {kinds.length > 1 ? (
        <View style={styles.choices} testID="pace-touch-kinds">
          {kinds.map((k) => (
            <Choice key={k} label={t(KIND_WORDS[k])} on={k === shown} onPress={() => setKind(k)} testID={`pace-touch-kind-${k}`} />
          ))}
        </View>
      ) : null}
      <View style={styles.choices} testID="pace-touch-cuts">
        {(['surah', 'juz'] as const).map((c) => (
          <Choice key={c} label={t(c === 'surah' ? 'pace.touch.surah' : 'pace.touch.juz')} on={c === cut} onPress={() => chooseCut(c)} testID={`pace-touch-cut-${c}`} />
        ))}
      </View>
      <FindSheet visible={finding} items={items} onPick={({ of, number }) => pick(of as PartCut, number)} onClose={() => onFound?.()} />
    </View>
  );
}

function Choice({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID: string }) {
  const { palette } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.choice, on && { backgroundColor: palette.text }]} testID={testID}>
      <ChromeText style={[typeV2.button, { color: on ? palette.bg : palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>
        {label}
      </ChromeText>
    </Tap>
  );
}

/** On the UI thread: whether a touch is on the bow, within a finger of it (lib/pace/bow's onBow). */
function nearBow(g: { cx: number; cy: number; r: number }, x: number, y: number, finger = 30): boolean {
  'worklet';
  return Math.abs(Math.hypot(x - g.cx, y - g.cy) - g.r) <= finger && y <= g.cy + finger;
}

/** On the UI thread: how far along the bow a touch is (lib/pace/bow's pageAt, as a fraction). */
function touchT(g: { cx: number; cy: number; r: number; rtl: boolean }, x: number, y: number): number {
  'worklet';
  const a0 = Math.atan2(g.cy - y, x - g.cx);
  const a = a0 < 0 ? (x < g.cx ? Math.PI : 0) : a0;
  return g.rtl ? a / Math.PI : 1 - a / Math.PI;
}

function bowPoint(g: { cx: number; cy: number; r: number; rtl: boolean }, tAlong: number): { x: number; y: number } {
  'worklet';
  const a = g.rtl ? Math.PI * tAlong : Math.PI * (1 - tAlong);
  return { x: g.cx + g.r * Math.cos(a), y: g.cy - g.r * Math.sin(a) };
}

const styles = StyleSheet.create({
  page: { alignItems: 'center', paddingHorizontal: layoutV2.gutter, paddingTop: 24, gap: 14 },
  drawing: { position: 'absolute', top: 0, left: 0 },
  middle: { alignItems: 'center', gap: 2 },
  figure: { fontSize: 44, lineHeight: 50, fontWeight: '700', letterSpacing: -1 },
  center: { textAlign: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  choice: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center' },
  empty: { paddingHorizontal: layoutV2.gutter, paddingTop: 48, alignItems: 'center', gap: 10 },
  emptyLine: { textAlign: 'center' },
});
