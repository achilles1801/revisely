// The sun, drawn (ACT-47; lib/sunView and lib/sunDrawing say what): a ray a page in the mushaf's order, the times round in the
// middle. A finger lights the surah under it.
//
// Nothing here renders in React while a finger moves: what it lights is a shared value, found by its angle on the UI thread, and
// the words (the page's) are told once it rests on a surah. Each part is an Svg of its own, so lighting a surah redraws that
// surah's rays and not 450 (react-native-svg on Android draws a whole Svg into a bitmap each time); the rest only fades, as a
// view. The opening draws a cover in the page's ground over the rays and opens it, for the same reason.
//
// The page rests where React lays it out (SCHED-9): the opening's views are gone when it ends, by the clock and not by the
// animation's word.

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Stop } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { useReduceMotion } from '../../design/motion';
import { currentLanguage } from '../../i18n';
import { coverPath, GLOW_EDGES, GLOW_FILL, GLOW_FULL, GLOW_REACH, sunDrawing, sunLit, type SunDrawing } from '../../lib/sunDrawing';
import { fingerStretches, roundPath, stretchAt, sunMiddle, sunPoint, sunRadii, sunTouch, type SunFrame, type SunPage } from '../../lib/sunView';
import type { SunRounds } from '../../lib/sunWords';
import { sunV2, type SunTokens } from '../../theme/v2';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedView = Animated.View;

/** The opening: the light runs out from the middle, from the first page round to the last. It waits for the page to slide in. */
export const OPEN_MS = 720;
export const OPEN_AFTER_MS = 180;
/** The words are told of a surah once the finger has rested on it this long. */
export const REST_MS = 50;
/** A touch held this long is the sun's; a quicker one that moves up or down scrolls the page. */
export const HOLD_MS = 150;
/** A quick tap keeps its surah lit this long: lifting at once would take its words away unread. */
export const TAP_STAYS_MS = 2000;

export const NONE = 0;
export const MIDDLE = -1;

/** What is under the finger: a surah, the middle, or nothing. */
export type SunTarget = number | 'middle' | null;
const target = (n: number): SunTarget => (n === NONE ? null : n === MIDDLE ? 'middle' : n);

export interface SunStep {
  surah: number;
  /** VoiceOver's words for it: "Yusuf, 37 days, late". */
  value: string;
}

export function QuranSun({
  pages,
  days,
  size,
  fontScale,
  mirrored,
  rounds,
  label,
  hint,
  steps,
  onRest,
  open = true,
  testID = 'quran-sun',
}: {
  pages: readonly SunPage[];
  /** The days a ray's length is against (lib/sunView roundDays). */
  days: number;
  /** The box's side. */
  size: number;
  fontScale: number;
  /** Arabic: the pages go round the other way. */
  mirrored: boolean;
  /** The times round; null until the items are in: no number and no arc, the rays don't wait for them. */
  rounds: SunRounds | null;
  label: string;
  hint: string;
  /** The surahs in VoiceOver's order: the late ones, then the rest. */
  steps: readonly SunStep[];
  /** A finger rests on a surah or the middle, or has gone. */
  onRest: (at: SunTarget) => void;
  /** Whether it opens when it is first shown. */
  open?: boolean;
  testID?: string;
}) {
  const { palette, isDark } = useTheme();
  const tokens = useMemo(() => sunV2(isDark, palette.accent), [isDark, palette.accent]);
  const reduceMotion = useReduceMotion();
  const haptics = useHaptics();
  const id = `sun${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const frame: SunFrame = useMemo(() => ({ size, ...sunRadii(size), mirrored }), [size, mirrored]);
  const drawing = useMemo(() => sunDrawing(pages, days, frame), [pages, days, frame]);
  const lit = useMemo(() => sunLit(pages, days, frame, drawing, reduceMotion), [pages, days, frame, drawing, reduceMotion]);
  const { opening, t } = useOpening(open && !reduceMotion);

  // ── The finger ─────────────────────────────────────────────────────────
  const touched = useSharedValue(NONE);
  const started = useSharedValue({ x: 0, y: 0, at: 0 });
  /** Held, or moved sideways: no scroll takes it any more. */
  const ours = useSharedValue(false);
  /** The finger itself was lifted (a scroll that took the touch lifts nothing). */
  const lifted = useSharedValue(false);
  const { down, moved, up } = useFinger(onRest, haptics.selection, touched);
  const stretches = useMemo(() => fingerStretches(pages, drawing.layout), [pages, drawing.layout]);
  const ends = useMemo(() => stretches.map((s) => s.to), [stretches]);
  const surahs = useMemo(() => stretches.map((s) => s.surah), [stretches]);
  const hasMiddle = rounds != null;
  const gesture = useMemo(() => {
    const { inner, outer } = frame;
    const at = (x: number, y: number, held: boolean): number => {
      'worklet';
      const { turn, radius } = sunTouch({ size, mirrored }, x, y);
      if (radius < inner - 4) return hasMiddle ? MIDDLE : NONE;
      if (!held && radius > outer + 24) return NONE;
      return surahs[stretchAt(ends, turn)];
    };
    const light = (n: number) => {
      'worklet';
      if (n === touched.value) return;
      touched.value = n;
      runOnJS(moved)(n);
    };
    return Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((e, state) => {
        const touch = e.changedTouches[0];
        const n = e.numberOfTouches > 1 || touch == null ? NONE : at(touch.x, touch.y, false);
        if (n === NONE) {
          state.fail();
          return;
        }
        started.value = { x: touch.x, y: touch.y, at: Date.now() };
        ours.value = false;
        lifted.value = false;
        runOnJS(down)();
        light(n);
      })
      .onTouchesMove((e, state) => {
        const touch = e.changedTouches[0];
        if (touch == null) return;
        if (!ours.value) {
          const dx = Math.abs(touch.x - started.value.x);
          const dy = Math.abs(touch.y - started.value.y);
          const held = Date.now() - started.value.at >= HOLD_MS;
          if (!held && dy > 10 && dy > dx) {
            state.fail();
            return;
          }
          if (!held && dx <= 8) return;
          ours.value = true;
          state.activate();
        }
        const n = at(touch.x, touch.y, true);
        if (n !== NONE) light(n);
      })
      .onTouchesUp((_e, state) => {
        lifted.value = true;
        state.end();
      })
      .onTouchesCancelled((_e, state) => state.fail())
      .onFinalize(() => {
        if (touched.value === NONE) return;
        const tap = lifted.value && !ours.value && Date.now() - started.value.at < HOLD_MS * 2;
        ours.value = false;
        runOnJS(up)(tap);
      })
      .withTestId(`${testID}-finger`);
  }, [frame, size, mirrored, ends, surahs, hasMiddle, down, moved, up, touched, started, ours, lifted, testID]);

  const fade = reduceMotion ? 0 : 120;
  const raysStyle = useAnimatedStyle(() => ({ opacity: withTiming(touched.value === NONE ? 1 : 0.25, { duration: fade }) }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: withTiming(touched.value === NONE ? 1 : 0, { duration: fade }) }));
  const middleStyle = useAnimatedStyle(() => ({ opacity: withTiming(touched.value > 0 ? 0.35 : 1, { duration: fade }) }));

  // ── VoiceOver: one adjustable, a surah at a time ───────────────────────
  const [step, setStep] = useState(0);
  const here = steps.length > 0 ? steps[Math.min(step, steps.length - 1)] : null;
  const onAction = (e: AccessibilityActionEvent) => {
    const by = e.nativeEvent.actionName === 'increment' ? 1 : e.nativeEvent.actionName === 'decrement' ? -1 : 0;
    if (by !== 0 && steps.length > 0) setStep((s) => (Math.min(s, steps.length - 1) + by + steps.length) % steps.length);
  };

  const parts = { drawing, frame, tokens, id };
  return (
    <GestureDetector gesture={gesture}>
      <View
        style={{ width: size, height: size }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityValue={here ? { text: here.value } : undefined}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        collapsable={false}
        testID={testID}
      >
        <View style={styles.fill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <AnimatedView style={[styles.fill, glowStyle]}>
            <Glow {...parts} />
          </AnimatedView>
          <AnimatedView style={[styles.fill, middleStyle]}>
            <Middle {...parts} rounds={rounds} fontScale={fontScale} touched={touched} open={opening ? t : null} ink={palette.text} testID={testID} />
          </AnimatedView>
          <Ground {...parts} bg={palette.bg} />
          <AnimatedView style={[styles.fill, raysStyle]}>
            <Rays {...parts} ink={palette.text} testID={testID} />
          </AnimatedView>
          <Lit {...parts} lit={lit} touched={touched} ink={palette.text} />
          {opening ? <Cover {...parts} t={t} bg={palette.bg} /> : null}
        </View>
      </View>
    </GestureDetector>
  );
}

// ── The opening ────────────────────────────────────────────────────────────

/** Whether it is still opening, and how far (0 … 1). Over by the clock, whatever the animation says. */
export function useOpening(opens: boolean): { opening: boolean; t: SharedValue<number>; end: () => void } {
  const [opening, setOpening] = useState(opens);
  const t = useSharedValue(opens ? 0 : 1);
  useEffect(() => {
    if (!opens) {
      setOpening(false);
      return;
    }
    t.value = withDelay(OPEN_AFTER_MS, withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.quad) }));
    const over = setTimeout(() => setOpening(false), OPEN_AFTER_MS + OPEN_MS + 60);
    return () => clearTimeout(over);
    // Once, when it is first shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opens]);
  return { opening, t, end: useCallback(() => setOpening(false), []) };
}

// ── The finger, on the JS side ─────────────────────────────────────────────

/** What a finger says to React: a tick as each surah passes, and the words once it rests on one. Made once. */
function useFinger(onRest: (at: SunTarget) => void, tick: () => void, touched: SharedValue<number>) {
  const latest = useRef({ onRest, tick });
  latest.current = { onRest, tick };
  const timers = useRef<{ rest?: ReturnType<typeof setTimeout>; stays?: ReturnType<typeof setTimeout> }>({});
  const said = useRef<number>(NONE);
  const [js] = useState(() => {
    const stop = () => {
      clearTimeout(timers.current.rest);
      clearTimeout(timers.current.stays);
    };
    const say = (n: number) => {
      if (said.current === n) return;
      said.current = n;
      latest.current.onRest(target(n));
    };
    const clear = () => {
      stop();
      touched.value = NONE;
      say(NONE);
    };
    return {
      down: stop,
      moved: (n: number) => {
        if (n !== NONE) latest.current.tick();
        clearTimeout(timers.current.rest);
        timers.current.rest = setTimeout(() => say(n), REST_MS);
      },
      up: (tap: boolean) => {
        if (!tap) {
          clear();
          return;
        }
        timers.current.stays = setTimeout(clear, TAP_STAYS_MS);
      },
      stop,
    };
  });
  useEffect(() => js.stop, [js]);
  return js;
}

// ── The parts ──────────────────────────────────────────────────────────────

export interface Part {
  drawing: SunDrawing;
  frame: SunFrame;
  tokens: SunTokens;
  id: string;
}

/** A ray's light: from the middle outwards, the same for every ray. */
export function Light({ id, frame, tokens, reach = 0 }: { id: string; frame: SunFrame; tokens: SunTokens; reach?: number }) {
  const c = frame.size / 2;
  return (
    <Defs>
      <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={c} cy={c} fx={c} fy={c} r={frame.outer + 4 + reach}>
        <Stop offset={(frame.inner / frame.outer) * 0.97} stopColor={tokens.in} />
        <Stop offset={0.5} stopColor={tokens.mid} />
        <Stop offset={0.74} stopColor={tokens.hot} />
        <Stop offset={1} stopColor={tokens.tip} />
      </RadialGradient>
    </Defs>
  );
}

export const Box = ({ size, children }: { size: number; children: React.ReactNode }) => (
  <Svg width={size} height={size} style={styles.fill}>
    {children}
  </Svg>
);

const dimmed = (drawing: SunDrawing) => (drawing.slices === '' ? 1 : 0.84);

export const Glow = React.memo(function Glow({ drawing, frame, tokens, id }: Part) {
  if (drawing.petals === '') return null;
  const paint = `url(#${id}g)`;
  return (
    <Box size={frame.size}>
      <Light id={`${id}g`} frame={frame} tokens={tokens} reach={GLOW_REACH} />
      <G opacity={(tokens.glow / GLOW_FULL) * dimmed(drawing)}>
        {drawing.lines ? null : <Path d={drawing.petals} fill={paint} fillOpacity={GLOW_FILL} />}
        {GLOW_EDGES.map((e) => (
          <Path
            key={e.width}
            d={drawing.petals}
            fill="none"
            stroke={paint}
            strokeOpacity={e.opacity}
            strokeWidth={e.width + (drawing.lines ? drawing.lineWidth : 0)}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </G>
    </Box>
  );
});

/** Over the middle and under the rays: the slices through its rim, what isn't memorized, and today's bead. */
export const Ground = React.memo(function Ground({ drawing, frame, tokens, id, bg }: Part & { bg: string }) {
  const { bead } = drawing;
  return (
    <Box size={frame.size}>
      {bead ? (
        <Defs>
          <RadialGradient id={`${id}b`} gradientUnits="userSpaceOnUse" cx={bead.x} cy={bead.y} fx={bead.x} fy={bead.y} r={19}>
            <Stop offset={0} stopColor={tokens.hot} stopOpacity={tokens.beadGlow} />
            <Stop offset={0.35} stopColor={tokens.hot} stopOpacity={tokens.beadGlow * 0.78} />
            <Stop offset={0.65} stopColor={tokens.hot} stopOpacity={tokens.beadGlow * 0.25} />
            <Stop offset={1} stopColor={tokens.hot} stopOpacity={0} />
          </RadialGradient>
        </Defs>
      ) : null}
      {drawing.slices === '' ? null : <Path d={drawing.slices} fill={bg} />}
      {drawing.rest === '' ? null : <Path d={drawing.rest} fill={tokens.rest} />}
      {bead ? <Circle cx={bead.x} cy={bead.y} r={19} fill={`url(#${id}b)`} /> : null}
      {bead ? <Circle cx={bead.x} cy={bead.y} r={3.8} fill={tokens.bead} /> : null}
    </Box>
  );
});

export const Rays = React.memo(function Rays({ drawing, frame, tokens, id, ink, testID }: Part & { ink: string; testID: string }) {
  const paint = `url(#${id})`;
  return (
    <Box size={frame.size}>
      <Light id={id} frame={frame} tokens={tokens} />
      {drawing.ghosts === '' ? null : <Path d={drawing.ghosts} fill={ink} fillOpacity={tokens.ghost} testID={`${testID}-ghosts`} />}
      {drawing.rays.map((r) =>
        drawing.lines && !drawing.shapes ? (
          <Path key={r.juz} d={r.d} fill="none" stroke={paint} strokeWidth={drawing.lineWidth} strokeLinecap="round" opacity={dimmed(drawing)} testID={`${testID}-juz-${r.juz}`} />
        ) : (
          <Path key={r.juz} d={r.d} fill={paint} opacity={dimmed(drawing)} testID={`${testID}-juz-${r.juz}`} />
        ),
      )}
      {drawing.fresh === '' ? null : <Path d={drawing.fresh} fill={tokens.fresh} testID={`${testID}-fresh`} />}
    </Box>
  );
});

/** The surah under the finger. */
function Lit({ drawing, frame, tokens, id, lit, touched, ink }: Part & { lit: readonly { rays: string; ghosts: string }[]; touched: SharedValue<number>; ink: string }) {
  const rays = useMemo(() => lit.map((l) => l.rays || 'M0 0'), [lit]);
  const ghosts = useMemo(() => lit.map((l) => l.ghosts || 'M0 0'), [lit]);
  const raysProps = useAnimatedProps(() => ({ d: touched.value > 0 ? rays[touched.value - 1] : 'M0 0' }));
  const ghostProps = useAnimatedProps(() => ({ d: touched.value > 0 ? ghosts[touched.value - 1] : 'M0 0' }));
  const paint = `url(#${id}l)`;
  return (
    <Box size={frame.size}>
      <Light id={`${id}l`} frame={frame} tokens={tokens} />
      <AnimatedPath animatedProps={ghostProps} fill={ink} fillOpacity={0.5} />
      {drawing.lines ? (
        <AnimatedPath animatedProps={raysProps} fill="none" stroke={paint} strokeWidth={drawing.lineWidth} strokeLinecap="round" />
      ) : (
        <AnimatedPath animatedProps={raysProps} fill={paint} />
      )}
    </Box>
  );
}

export function Cover({ drawing, frame, t, bg }: Part & { t: SharedValue<number>; bg: string }) {
  const { ends } = drawing;
  const { size, inner, mirrored } = frame;
  const path = useAnimatedProps(() => ({ d: coverPath(t.value, ends, size, inner, mirrored) }));
  // The light outside the rays comes in over the last of it.
  const style = useAnimatedStyle(() => ({ opacity: t.value < 0.8 ? 1 : Math.max(0, (1 - t.value) / 0.2) }));
  return (
    <AnimatedView style={[styles.fill, style]}>
      <Box size={size}>
        <AnimatedPath animatedProps={path} fill={bg} fillRule="evenodd" />
      </Box>
    </AnimatedView>
  );
}

/** The middle: the disc, its ring with the round in hand on it, the number and its words. */
export function Middle({
  frame,
  tokens,
  rounds,
  fontScale,
  touched,
  open,
  ink,
  testID,
}: Part & { rounds: SunRounds | null; fontScale: number; touched: SharedValue<number>; open: SharedValue<number> | null; ink: string; testID: string }) {
  const { size, inner } = frame;
  const c = size / 2;
  const share = rounds && rounds.share > 0.02 ? rounds.share : 0;
  return (
    <>
      <Box size={size}>
        <Circle cx={c} cy={c} r={inner - 1.5} fill={tokens.core} />
        <Circle cx={c} cy={c} r={inner - 7} fill="none" stroke={tokens.rim} strokeWidth={3} />
        {share === 0 || open ? null : <InHand frame={frame} share={share} color={tokens.hot} touched={touched} testID={testID} />}
      </Box>
      {share === 0 || !open ? null : <InHandOpening frame={frame} share={share} color={tokens.hot} t={open} />}
      {rounds ? <NumberInMiddle key={open ? 'opening' : 'still'} inner={inner} rounds={rounds} fontScale={fontScale} open={open} ink={ink} words={tokens.words} testID={testID} /> : null}
    </>
  );
}

function InHand({ frame, share, color, touched, testID }: { frame: SunFrame; share: number; color: string; touched: SharedValue<number>; testID: string }) {
  const wide = useAnimatedProps(() => ({ strokeWidth: touched.value === MIDDLE ? 4 : 3 }));
  const [from, to] = [sunPoint(frame, frame.inner - 7, 0), sunPoint(frame, frame.inner - 7, share)];
  return (
    <>
      <AnimatedPath animatedProps={wide} d={roundPath(frame, frame.inner - 7, share)} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" testID={`${testID}-round`} />
      {/* Its ends are discs of their own: Android drew the line's own round end square on one account and round on the others. */}
      <Circle cx={from.x} cy={from.y} r={1.5} fill={color} />
      <Circle cx={to.x} cy={to.y} r={1.5} fill={color} />
    </>
  );
}

/** While it opens, the round in hand runs round to where it is. */
function InHandOpening({ frame, share, color, t }: { frame: SunFrame; share: number; color: string; t: SharedValue<number> }) {
  const { size, inner, mirrored } = frame;
  const path = useAnimatedProps(() => {
    const k = Math.max(0, Math.min(1, (t.value - 0.35) / 0.5));
    const a = Math.max(0.0001, share * k) * 2 * Math.PI;
    const r = inner - 7;
    const x = size / 2 + (mirrored ? -1 : 1) * r * Math.sin(a);
    const y = size / 2 - r * Math.cos(a);
    return { d: `M${size / 2} ${size / 2 - r}A${r} ${r} 0 ${a > Math.PI ? 1 : 0} ${mirrored ? 0 : 1} ${x} ${y}` };
  });
  return (
    <Box size={size}>
      <AnimatedPath animatedProps={path} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" />
    </Box>
  );
}

/** Drawn at its own size, whatever the text size (its words grow a little): it is part of the drawing, and VoiceOver reads it. */
function NumberInMiddle({
  inner,
  rounds,
  fontScale,
  open,
  ink,
  words,
  testID,
}: {
  inner: number;
  rounds: SunRounds;
  fontScale: number;
  open: SharedValue<number> | null;
  ink: string;
  words: string;
  testID: string;
}) {
  const arabic = currentLanguage() === 'ar';
  const m = sunMiddle(inner, rounds.text, rounds.units, { first: rounds.first, fontScale, factor: arabic && Platform.OS === 'android' ? 1.25 : 1 });
  // A line's baseline in its box: the system font's is 0.95 of the type size down a line of 1.2.
  const numberTop = m.baseline - m.size * 0.955;
  return (
    <FadeIn open={open}>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[styles.line, { color: ink, fontSize: m.size, lineHeight: m.size * 1.2, fontWeight: '700', letterSpacing: arabic ? 0 : -1, marginTop: numberTop }]}
        testID={`${testID}-number`}
      >
        {rounds.text}
      </Text>
      {m.unit ? (
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[styles.line, { color: words, fontSize: m.unit.size, lineHeight: m.unit.size * 1.6, marginTop: m.unit.baseline - m.unit.size * 1.155 }]}
          testID={`${testID}-unit`}
        >
          {m.unit.text}
        </Text>
      ) : null}
    </FadeIn>
  );
}

function FadeIn({ open, children }: { open: SharedValue<number> | null; children: React.ReactNode }) {
  return open ? <FadingIn t={open}>{children}</FadingIn> : <View style={styles.middle}>{children}</View>;
}

function FadingIn({ t, children }: { t: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (t.value - 0.35) / 0.5)) }));
  return <AnimatedView style={[styles.middle, style]}>{children}</AnimatedView>;
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, start: 0, end: 0, bottom: 0 },
  // From the sun's middle down: each line is placed by its own margin.
  middle: { position: 'absolute', top: '50%', start: 0, end: 0, height: 0 },
  line: { position: 'absolute', top: 0, start: 0, end: 0, textAlign: 'center' },
});
