// The sun, drawn (ACT-47): cut by Juz, Surah or Page, with what is lit (ACT-54) and the mark it turns under (ACT-56). Nothing
// here renders while a finger moves: the light is a shared value (useSunMover). The middle never turns; what turns is two views (the
// light round the rays, and all that is over the middle), textures on Android meanwhile, so nothing in them is drawn again.

import React, { useEffect, useId, useMemo, useState } from 'react';
import { Platform, StyleSheet, View, type AccessibilityActionEvent, type AccessibilityActionInfo } from 'react-native';
import { Path } from 'react-native-svg';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { LIT_BEHIND, LIT_LATE, unitsLit, type SunDrawing, type UnitLit } from '../../lib/sunDrawing';
import type { SunFrame, SunPage } from '../../lib/sunView';
import type { SunRounds } from '../../lib/sunWords';
import { sunV2 } from '../../theme/v2';
import { Box, Cover, Glow, Ground, Light, Middle, MIDDLE, NONE, Rays, type Part } from './sunParts';
import { SunLabels } from './SunLabels';
import type { SunMover } from './useSunMover';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ANDROID = Platform.OS === 'android';
/** Another cut: the rays cross-fade over this long. */
export const CUT_MS = 160;

export function QuranSun({
  drawing,
  pages,
  days,
  frame,
  fontScale,
  rounds,
  mover,
  mark,
  still,
  fades,
  opening,
  label,
  hint,
  value,
  actions,
  onAction,
  testID = 'quran-sun',
}: {
  drawing: SunDrawing;
  pages: readonly SunPage[];
  days: number;
  frame: SunFrame;
  fontScale: number;
  /** The times round; null until the items are in. */
  rounds: SunRounds | null;
  mover: SunMover;
  /** The mark at 6 o'clock; none with Reduce Motion, where nothing turns. */
  mark: boolean;
  still: boolean;
  /** Another cut cross-fades (not while the sun is turned). */
  fades: boolean;
  /** The opening's clock while it opens (QuranSun useOpening). */
  opening: SharedValue<number> | null;
  label: string;
  hint: string;
  value: string | undefined;
  actions: AccessibilityActionInfo[];
  onAction: (e: AccessibilityActionEvent) => void;
  testID?: string;
}) {
  const { palette, isDark } = useTheme();
  const tokens = useMemo(() => sunV2(isDark, palette.accent), [isDark, palette.accent]);
  const id = `sun${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { lit, turned, moving } = mover;
  const shines = useMemo(() => unitsLit(days, frame, drawing, still), [days, frame, drawing, still]);
  const fade = still ? 0 : 120;
  const raysStyle = useAnimatedStyle(() => ({
    opacity: withTiming(lit.value === NONE ? 1 : 0.25, { duration: fade }),
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: withTiming(lit.value === NONE ? 1 : 0, { duration: fade }) }));
  const middleStyle = useAnimatedStyle(() => ({ opacity: withTiming(lit.value > 0 ? 0.35 : 1, { duration: fade }) }));
  // Anticlockwise in Arabic, as the pages go round.
  const sign = frame.mirrored ? -360 : 360;
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: `${turned.value * sign}deg` }] }));
  const layer = useAnimatedProps(() => (ANDROID ? { renderToHardwareTextureAndroid: moving.value === 1 } : {}));
  const leaving = useLeaving(drawing, fades);

  const { size } = frame;
  const parts = { frame, tokens };
  return (
    <GestureDetector gesture={mover.onSun}>
      <View
        style={{ width: size, height: size }}
        // A tap on the sun is the sun's: the page's own (back to rest) never hears it.
        onStartShouldSetResponder={() => true}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityValue={value == null ? undefined : { text: value }}
        accessibilityActions={actions}
        onAccessibilityAction={onAction}
        collapsable={false}
        testID={testID}
      >
        <View style={styles.fill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.fill, glowStyle]}>
            <Animated.View style={[styles.fill, turn]} animatedProps={layer}>
              <Glow {...parts} drawing={drawing} id={id} bg={palette.bg} testID={testID} />
              {leaving ? (
                <Leaving key={leaving.layout.cut}>
                  <Glow {...parts} drawing={leaving} id={`${id}o`} bg={palette.bg} testID={`${testID}-leaving`} />
                </Leaving>
              ) : null}
            </Animated.View>
          </Animated.View>
          <Animated.View style={[styles.fill, middleStyle]}>
            <Middle
              {...parts}
              drawing={drawing}
              id={id}
              rounds={rounds}
              fontScale={fontScale}
              touched={lit}
              open={opening}
              ink={palette.text}
              testID={testID}
            />
          </Animated.View>
          <Animated.View style={[styles.fill, turn]} animatedProps={layer}>
            <Ground {...parts} drawing={drawing} id={id} bg={palette.bg} />
            <Animated.View style={[styles.fill, raysStyle]}>
              <Rays {...parts} drawing={drawing} id={id} ink={palette.text} testID={testID} />
              {leaving ? (
                <Leaving key={leaving.layout.cut}>
                  <Rays {...parts} drawing={leaving} id={`${id}o`} ink={palette.text} testID={`${testID}-leaving`} />
                </Leaving>
              ) : null}
            </Animated.View>
            <Lit {...parts} drawing={drawing} id={`${id}l`} shines={shines} lit={lit} ink={palette.text} testID={`${testID}-lit`} />
          </Animated.View>
          {opening ? <Cover {...parts} drawing={drawing} id={id} t={opening} bg={palette.bg} /> : null}
          <SunLabels
            drawing={drawing}
            pages={pages}
            days={days}
            frame={frame}
            fontScale={fontScale}
            lit={lit}
            turned={turned}
            mark={mark}
            still={still}
            opening={opening}
            color={tokens.words}
          />
          {mark ? <Mark frame={frame} lit={lit} ink={palette.text} /> : null}
        </View>
      </View>
    </GestureDetector>
  );
}

/** The cut that was shown, while it fades off the next one: gone by the clock, whatever the animation says. */
function useLeaving(drawing: SunDrawing, fades: boolean): SunDrawing | null {
  const [shown, setShown] = useState(drawing);
  const [leaving, setLeaving] = useState<SunDrawing | null>(null);
  // In the same commit as the next one, so it is never gone for a frame.
  if (drawing !== shown) {
    setShown(drawing);
    // The account's own pages changed: no fade.
    setLeaving(fades && shown.layout.cut !== drawing.layout.cut ? shown : null);
  }
  useEffect(() => {
    if (!leaving) return undefined;
    const over = setTimeout(() => setLeaving(null), CUT_MS + 60);
    return () => clearTimeout(over);
  }, [leaving]);
  return leaving;
}

function Leaving({ children }: { children: React.ReactNode }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withTiming(0, { duration: CUT_MS, easing: Easing.linear });
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.fill, style]}>{children}</Animated.View>;
}

/** What is lit: its full length behind it, and its own rays on that; a late one has only the length. */
const Lit = React.memo(function Lit({
  frame,
  tokens,
  id,
  shines,
  lit,
  ink,
  testID,
}: Part & { shines: readonly UnitLit[]; lit: SharedValue<number>; ink: string; testID: string }) {
  const behind = useMemo(() => shines.map((u) => u.behind), [shines]);
  const rays = useMemo(() => shines.map((u) => u.rays || 'M0 0'), [shines]);
  const late = useMemo(() => shines.map((u) => u.late), [shines]);
  const behindProps = useAnimatedProps(() => ({
    d: behind[lit.value - 1] ?? 'M0 0',
    fillOpacity: late[lit.value - 1] ? LIT_LATE : LIT_BEHIND,
  }));
  const raysProps = useAnimatedProps(() => ({ d: rays[lit.value - 1] ?? 'M0 0' }));
  return (
    <View style={styles.fill}>
      <Box size={frame.size}>
        <Light id={id} frame={frame} tokens={tokens} />
        <AnimatedPath animatedProps={behindProps} fill={ink} testID={`${testID}-behind`} />
        <AnimatedPath animatedProps={raysProps} fill={`url(#${id})`} testID={`${testID}-rays`} />
      </Box>
    </View>
  );
});

/** Where what is lit comes to, at 6 o'clock: it never turns. */
function Mark({ frame, lit, ink }: { frame: SunFrame; lit: SharedValue<number>; ink: string }) {
  const small = frame.size < 400;
  const style = useAnimatedStyle(() => ({ opacity: lit.value === NONE || lit.value === MIDDLE ? 0.45 : 1 }));
  return (
    <Animated.View
      style={[
        styles.mark,
        {
          top: frame.size / 2 + frame.outer + (small ? 8 : 12),
          height: small ? 8 : 12,
          start: frame.size / 2 - 1.25,
          backgroundColor: ink,
        },
        style,
      ]}
      testID="sun-mark"
    />
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, start: 0, end: 0, bottom: 0 },
  mark: { position: 'absolute', width: 2.5, borderRadius: 1.25 },
});
