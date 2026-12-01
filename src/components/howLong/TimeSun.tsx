// The time tab's drawing (ACT-59): Coverage's sun with time for its petals, turned under the same mark by the same thumb (useSunMover).
// Nothing renders while a finger moves: what is lit is a shared value, and all that turns is one view (a texture on Android meanwhile).

import React, { useEffect, useId, useMemo, useState } from 'react';
import { Platform, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Path } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { LIT_BEHIND } from '../../lib/sunDrawing';
import type { TimeDrawing } from '../../lib/howLong/turnDrawing';
import type { TimeKind } from '../../lib/howLong/times';
import { shortest } from '../../lib/sunMove';
import { LABEL_MOST, LABEL_SIZE } from '../../lib/sunLabels';
import type { SunFrame } from '../../lib/sunView';
import type { SunRounds } from '../../lib/sunWords';
import { mixColors, sunV2, type PaletteV2, type SunTokens } from '../../theme/v2';
import { CUT_MS, Mark } from '../activity/QuranSun';
import { Coming, DialNumber, Word } from '../activity/SunLabels';
import { Box, Cover, Glow, Light, Middle, NONE } from '../activity/sunParts';
import type { SunMover } from '../activity/useSunMover';
import { kindColour } from './Clock';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ANDROID = Platform.OS === 'android';

/** Each kind's light: revising the sun's own, the accent; memorizing ink and reading quiet, as their figures and Home's rings are. */
export function kindTokens(kind: TimeKind, tokens: SunTokens, palette: PaletteV2): SunTokens {
  if (kind === 'revise') return tokens;
  const ink = kindColour(kind, palette);
  const part = (k: number) => mixColors(palette.bg, ink, k);
  return { ...tokens, in: part(0.42), mid: part(0.6), hot: part(0.82), tip: part(1) };
}

export interface TimeSunProps {
  drawing: TimeDrawing;
  kind: TimeKind;
  frame: SunFrame;
  fontScale: number;
  /** The days with any of it, of the days looked at, in the middle. */
  rounds: SunRounds;
  mover: SunMover;
  /** Reduce Motion: nothing turns, so there is no mark. */
  still: boolean;
  opening: SharedValue<number> | null;
  label: string;
  hint: string;
  value: string | undefined;
  onAction: (e: AccessibilityActionEvent) => void;
}

const STEPS = [{ name: 'increment' }, { name: 'decrement' }];

export function TimeSun({ drawing, kind, frame, fontScale, rounds, mover, still, opening, label, hint, value, onAction }: TimeSunProps) {
  const { palette, isDark } = useTheme();
  const tokens = useMemo(() => kindTokens(kind, sunV2(isDark, palette.accent), palette), [kind, isDark, palette]);
  const id = `time${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { lit, turned, moving } = mover;
  const fade = still ? 0 : 120;
  const petals = useAnimatedStyle(() => ({ opacity: withTiming(lit.value === NONE ? 1 : 0.25, { duration: fade }) }));
  const glow = useAnimatedStyle(() => ({ opacity: withTiming(lit.value === NONE ? 1 : 0, { duration: fade }) }));
  const middle = useAnimatedStyle(() => ({ opacity: withTiming(lit.value > 0 ? 0.35 : 1, { duration: fade }) }));
  // Anticlockwise in Arabic, as the petals go round.
  const sign = frame.mirrored ? -360 : 360;
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${turned.value * sign}deg` }] }));
  const layer = useAnimatedProps(() => (ANDROID ? { renderToHardwareTextureAndroid: moving.value === 1 } : {}));
  const parts = { frame, tokens };
  const halo = useMemo(() => ({ petals: drawing.petals, lines: false, lineWidth: 0, slices: '' }), [drawing]);
  return (
    <GestureDetector gesture={mover.onSun}>
      <View
        style={{ width: frame.size, height: frame.size }}
        // A tap on it is its own: the page's (back to rest) never hears it.
        onStartShouldSetResponder={() => true}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityValue={value == null ? undefined : { text: value }}
        accessibilityActions={STEPS}
        onAccessibilityAction={onAction}
        collapsable={false}
        testID="time-sun"
      >
        <View style={styles.fill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.fill, glow]}>
            <Animated.View style={[styles.fill, turn]} animatedProps={layer}>
              <Glow {...parts} drawing={halo} id={id} bg={palette.bg} testID="time-sun" />
            </Animated.View>
          </Animated.View>
          <Animated.View style={[styles.fill, middle]}>
            <Middle {...parts} rounds={rounds} fontScale={fontScale} touched={lit} open={opening} ink={palette.text} testID="time-sun" />
          </Animated.View>
          <Animated.View style={[styles.fill, turn]} animatedProps={layer}>
            <Animated.View style={[styles.fill, petals]}>
              <FadeIn key={`${kind}-${drawing.layout.cut}`} fades={!still && !opening}>
                <Petals drawing={drawing} frame={frame} tokens={tokens} id={id} />
              </FadeIn>
            </Animated.View>
            <Lit drawing={drawing} frame={frame} tokens={tokens} id={`${id}l`} lit={lit} ink={palette.text} />
          </Animated.View>
          {opening ? <Cover frame={frame} drawing={drawing} t={opening} bg={palette.bg} /> : null}
          <Labels drawing={drawing} frame={frame} fontScale={fontScale} lit={lit} turned={turned} still={still} opening={opening} color={tokens.words} />
          {still ? null : <Mark frame={frame} lit={lit} ink={palette.text} testID="time-mark" />}
        </View>
      </View>
    </GestureDetector>
  );
}

/** Another cut or kind comes in over CUT_MS, as Coverage's do; drawn at once, so it is there whatever the animation says. */
function FadeIn({ fades, children }: { fades: boolean; children: React.ReactNode }) {
  const [over, setOver] = useState(!fades);
  const opacity = useSharedValue(fades ? 0.2 : 1);
  useEffect(() => {
    if (over) return undefined;
    opacity.value = withTiming(1, { duration: CUT_MS, easing: Easing.linear });
    const done = setTimeout(() => setOver(true), CUT_MS + 60);
    return () => clearTimeout(done);
  }, [over, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return over ? <View style={styles.fill}>{children}</View> : <Animated.View style={[styles.fill, style]}>{children}</Animated.View>;
}

const Petals = React.memo(function Petals({ drawing, frame, tokens, id }: { drawing: TimeDrawing; frame: SunFrame; tokens: SunTokens; id: string }) {
  return (
    <Box size={frame.size}>
      <Light id={id} frame={frame} tokens={tokens} />
      {drawing.petals === '' ? null : <Path d={drawing.petals} fill={`url(#${id})`} testID="time-petals" />}
      {drawing.dots === '' ? null : <Path d={drawing.dots} fill={tokens.mid} testID="time-dots" />}
    </Box>
  );
});

/** What is lit: its full length behind it, and its petal a little longer. */
const Lit = React.memo(function Lit({ drawing, frame, tokens, id, lit, ink }: { drawing: TimeDrawing; frame: SunFrame; tokens: SunTokens; id: string; lit: SharedValue<number>; ink: string }) {
  const { behind } = drawing;
  const petals = useMemo(() => drawing.lit.map((d) => d || 'M0 0'), [drawing]);
  const behindProps = useAnimatedProps(() => ({ d: behind[lit.value - 1] ?? 'M0 0' }));
  const petalProps = useAnimatedProps(() => ({ d: petals[lit.value - 1] ?? 'M0 0' }));
  return (
    <View style={styles.fill}>
      <Box size={frame.size}>
        <Light id={id} frame={frame} tokens={tokens} />
        <AnimatedPath animatedProps={behindProps} fill={ink} fillOpacity={LIT_BEHIND} testID="time-lit-behind" />
        <AnimatedPath animatedProps={petalProps} fill={`url(#${id})`} testID="time-lit" />
      </Box>
    </View>
  );
});

const Labels = React.memo(function Labels({
  drawing,
  frame,
  fontScale,
  lit,
  turned,
  still,
  opening,
  color,
}: {
  drawing: TimeDrawing;
  frame: SunFrame;
  fontScale: number;
  lit: SharedValue<number>;
  turned: SharedValue<number>;
  still: boolean;
  opening: SharedValue<number> | null;
  color: string;
}) {
  const scale = labelScale(fontScale);
  const units = useMemo(() => drawing.layout.units.map((u) => [(u.arc.from + u.arc.to) / 2, Math.max(2 / 360, (u.arc.to - u.arc.from) / 2)] as const), [drawing]);
  const tall = LABEL_SIZE * scale * 1.4;
  const style = [styles.text, { color, fontSize: LABEL_SIZE * scale, lineHeight: tall, height: tall }];
  const atRest = useAnimatedStyle(() => ({
    opacity: withTiming(lit.value === NONE && Math.abs(shortest(turned.value)) < 1e-6 ? 1 : 0, { duration: still ? 0 : 120 }),
  }));
  return (
    <Coming opening={opening}>
      {drawing.dial.map((label) => (
        <DialNumber key={label.key} label={label} frame={frame} units={units} lit={lit} turned={turned} mark={!still} tall={tall} style={style} />
      ))}
      <Animated.View style={[styles.fill, atRest]}>
        {drawing.rest.map((label) => (
          <Word key={label.key} label={label} frame={frame} style={style} />
        ))}
      </Animated.View>
    </Coming>
  );
});

/** How much the words on it follow the text size. */
export const labelScale = (fontScale: number): number => Math.min(Math.max(1, fontScale), LABEL_MOST);

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, start: 0, end: 0, bottom: 0 },
  text: { textAlign: 'center', fontWeight: '500' },
});
