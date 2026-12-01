// What the sun is drawn with (ACT-47; lib/sunView and lib/sunDrawing say where everything is): the light round the rays, the middle
// with the times round, the rays, and the opening. QuranSun puts them together.
//
// Each part is an Svg of its own, so lighting one unit redraws its rays and not 450 (react-native-svg on Android draws a whole Svg
// into a bitmap each time); the rest only fades or turns, as a view. The opening draws a cover in the page's ground over the rays and
// opens it, for the same reason.
//
// The page rests where React lays it out (SCHED-9): the opening's views are gone when it ends, by the clock and not by the
// animation's word.

import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { currentLanguage } from '../../i18n';
import { coverPath, GLOW_EDGES, GLOW_FILL, GLOW_FULL, GLOW_REACH, glowStops, type SunDrawing } from '../../lib/sunDrawing';
import { roundPath, sunMiddle, sunPoint, type SunFrame } from '../../lib/sunView';
import type { SunRounds } from '../../lib/sunWords';
import type { SunTokens } from '../../theme/v2';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedView = Animated.View;

/** The opening: the light runs out from the middle, from the first page round to the last. It waits for the page to slide in. */
export const OPEN_MS = 720;
export const OPEN_AFTER_MS = 180;
/** The words are told of a surah once the finger has rested on it this long. */
export const REST_MS = 50;

export const NONE = 0;
export const MIDDLE = -1;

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

// ── The parts ──────────────────────────────────────────────────────────────

export interface Part {
  drawing: SunDrawing;
  frame: SunFrame;
  tokens: SunTokens;
  id: string;
}

/** A ray's light: from the middle outwards, the same for every ray. */
export function Light({ id, frame, tokens, reach = 0 }: { id: string; frame: SunFrame; tokens: Pick<SunTokens, 'in' | 'mid' | 'hot' | 'tip'>; reach?: number }) {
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

const dimmed = (drawing: Pick<SunDrawing, 'slices'>) => (drawing.slices === '' ? 1 : 0.84);

export const Glow = React.memo(function Glow({
  drawing,
  frame,
  tokens,
  id,
  bg,
  testID,
}: Omit<Part, 'drawing'> & { drawing: Pick<SunDrawing, 'petals' | 'lines' | 'lineWidth' | 'slices'>; bg: string; testID: string }) {
  if (drawing.petals === '') return null;
  const bright = (tokens.glow / GLOW_FULL) * dimmed(drawing);
  return (
    <Box size={frame.size}>
      {GLOW_EDGES.map((e, i) => (
        <React.Fragment key={e.width}>
          <Light id={`${id}g${i}`} frame={frame} tokens={glowStops(tokens, bg, e.light * bright)} reach={GLOW_REACH} />
          <Path
            d={drawing.petals}
            fill="none"
            stroke={`url(#${id}g${i})`}
            strokeWidth={e.width + (drawing.lines ? drawing.lineWidth : 0)}
            strokeLinejoin="round"
            strokeLinecap="round"
            testID={`${testID}-glow-${i}`}
          />
        </React.Fragment>
      ))}
      {drawing.lines ? null : (
        <>
          <Light id={`${id}g`} frame={frame} tokens={tokens} reach={GLOW_REACH} />
          <Path d={drawing.petals} fill={`url(#${id}g)`} fillOpacity={GLOW_FILL * bright} />
        </>
      )}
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
          <RadialGradient id={`${id}b`} gradientUnits="userSpaceOnUse" cx={bead.x} cy={bead.y} fx={bead.x} fy={bead.y} r={bead.halo}>
            <Stop offset={0} stopColor={tokens.hot} stopOpacity={tokens.beadGlow} />
            <Stop offset={0.35} stopColor={tokens.hot} stopOpacity={tokens.beadGlow * 0.78} />
            <Stop offset={0.65} stopColor={tokens.hot} stopOpacity={tokens.beadGlow * 0.25} />
            <Stop offset={1} stopColor={tokens.hot} stopOpacity={0} />
          </RadialGradient>
        </Defs>
      ) : null}
      {drawing.slices === '' ? null : <Path d={drawing.slices} fill={bg} />}
      {drawing.rest === '' ? null : <Path d={drawing.rest} fill={tokens.rest} />}
      {bead ? <Circle cx={bead.x} cy={bead.y} r={bead.halo} fill={`url(#${id}b)`} /> : null}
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

export function Cover({ drawing, frame, t, bg }: Pick<Part, 'frame'> & { drawing: Pick<SunDrawing, 'ends'>; t: SharedValue<number>; bg: string }) {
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
}: Pick<Part, 'frame' | 'tokens'> & {
  rounds: SunRounds | null;
  fontScale: number;
  touched: SharedValue<number>;
  open: SharedValue<number> | null;
  ink: string;
  testID: string;
}) {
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
