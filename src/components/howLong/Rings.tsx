// The rings, drawn (ACT-51; lib/howLong/rings says what): a ring a day, today outside, as long as its minutes. Dragged across, a
// day every few points lights, with a tick, and the words under the drawing become that day's. The opening sweeps round once.
//
// All the rings are one path, drawn once: what moves is drawn apart over it (the day lit, the cover that opens), and the rest only
// fades. It rests where React lays it out (SCHED-9): the cover is gone by the clock, not by the animation's word.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedProps, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { useReduceMotion } from '../../design/motion';
import { formatNumber, t } from '../../i18n';

import { arcPath, draggedTo, ringsDrawing, type RingsDrawing } from '../../lib/howLong/rings';
import type { DayTime, TimeKind, Usual } from '../../lib/howLong/times';
import { dayWords } from '../../lib/howLong/words';
import { Clock, kindColour } from './Clock';

const AnimatedPath = Animated.createAnimatedComponent(Path);

export const OPEN_MS = 720;
export const OPEN_AFTER_MS = 180;
/** A lit day is at least this wide, whatever its ring is. */
const LIT_WIDTH = 3.4;

export function Rings({
  days,
  kind,
  usual,
  size,
  picked,
  onPick,
  open = true,
}: {
  days: readonly DayTime[];
  kind: TimeKind;
  usual: Usual;
  size: number;
  /** The day lit, counted back from today; null: none. */
  picked: number | null;
  onPick: (k: number | null) => void;
  /** Whether it opens when it is first shown. */
  open?: boolean;
}) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const reduceMotion = useReduceMotion();
  const drawing = useMemo(() => ringsDrawing(days, kind, size), [days, kind, size]);
  const colour = kindColour(kind, palette);
  const { opening, t: swept } = useOpening(open && !reduceMotion);

  // ── The finger: a day for every few points across, back in time towards the start. A drag up or down scrolls the page. ─────────
  const n = days.length;
  const latest = useRef({ onPick, tick: haptics.selection, picked, n });
  latest.current = { onPick, tick: haptics.selection, picked, n };
  const from = useRef(0);
  const at = useRef<number | null>(null);
  const dragging = useRef(false);
  const [finger] = useState(() => ({
    start: () => {
      dragging.current = true;
      from.current = latest.current.picked ?? 0;
      at.current = null;
    },
    move: (dx: number) => {
      const k = draggedTo(from.current, I18nManager.isRTL ? dx : -dx, latest.current.n);
      if (k === at.current) return;
      at.current = k;
      latest.current.tick();
      latest.current.onPick(k);
    },
    // Lifted, or taken by something else mid-way. A touch that never became a drag lets go of nothing.
    end: () => {
      if (!dragging.current) return;
      dragging.current = false;
      latest.current.onPick(null);
    },
  }));
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-8, 8])
        .failOffsetY([-12, 12])
        .onStart(() => runOnJS(finger.start)())
        .onUpdate((e) => runOnJS(finger.move)(e.translationX))
        .onFinalize(() => runOnJS(finger.end)())
        .withTestId('how-long-rings-finger'),
    [finger],
  );

  const lit = picked == null ? null : (drawing.rings[picked] ?? null);
  const day = picked == null ? null : (days[picked] ?? null);
  const count = { figure: formatNumber(usual.days), words: t('howLong.ofDays', { count: days.length }) };
  const onAction = (e: AccessibilityActionEvent) => {
    const by = e.nativeEvent.actionName === 'increment' ? -1 : e.nativeEvent.actionName === 'decrement' ? 1 : 0;
    if (by === 0 || n === 0) return;
    // From nothing lit, either way begins at today.
    onPick(picked == null ? 0 : Math.max(0, Math.min(n - 1, picked + by)));
  };
  const said = day ? dayWords(day, kind) : null;
  return (
    <GestureDetector gesture={gesture}>
      <View
        style={{ width: size, height: size }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('howLong.ringsLabel', { days: `${count.figure} ${count.words}` })}
        accessibilityHint={t('howLong.ringsHint')}
        accessibilityValue={said ? { text: `${said.date}. ${said.line}` } : undefined}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAction}
        collapsable={false}
        testID="how-long-rings"
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Clock size={size} hours={drawing.hours} inner={drawing.inner} figure={count.figure} words={count.words}>
            <View style={[StyleSheet.absoluteFill, lit && styles.dim]}>
              <All drawing={drawing} colour={colour} />
            </View>
            {lit ? (
              <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
                {lit.turn > 0 ? (
                  <Path d={arcPath(size / 2, lit.r, lit.turn)} fill="none" stroke={colour} strokeWidth={Math.max(LIT_WIDTH, drawing.width)} testID="how-long-lit" />
                ) : (
                  // Nothing that day, or no minutes: its groove, seen.
                  <Path d={arcPath(size / 2, lit.r, 1)} fill="none" stroke={palette.secondary} strokeWidth={1.4} strokeDasharray="0.1 5" strokeLinecap="round" testID="how-long-lit-none" />
                )}
              </Svg>
            ) : null}
            {opening ? <Cover size={size} drawing={drawing} t={swept} bg={palette.bg} /> : null}
          </Clock>
        </View>
      </View>
    </GestureDetector>
  );
}

const All = React.memo(function All({ drawing, colour }: { drawing: RingsDrawing; colour: string }) {
  return (
    <Svg width={drawing.size} height={drawing.size}>
      {drawing.path ? <Path d={drawing.path} fill="none" stroke={colour} strokeWidth={drawing.width} testID="how-long-rings-path" /> : null}
      {drawing.dots ? <Path d={drawing.dots} fill="none" stroke={colour} strokeWidth={Math.max(2.4, Math.min(5, drawing.width))} strokeLinecap="round" testID="how-long-rings-dots" /> : null}
    </Svg>
  );
});

/** The page's ground over what hasn't been swept yet: one band, so drawing it again every frame is cheap. */
function Cover({ size, drawing, t: swept, bg }: { size: number; drawing: RingsDrawing; t: SharedValue<number>; bg: string }) {
  const [inner, outer] = [drawing.inner - 1, (drawing.rings[0]?.r ?? size / 2) + drawing.width];
  const c = size / 2;
  const path = useAnimatedProps(() => {
    const a = 2 * Math.PI * Math.min(0.999, Math.max(0, swept.value));
    const [x, y] = [Math.sin(a), Math.cos(a)];
    const large = a < Math.PI ? 1 : 0;
    return { d: `M${c + outer * x} ${c - outer * y}A${outer} ${outer} 0 ${large} 1 ${c - 0.01} ${c - outer}L${c - 0.01} ${c - inner}A${inner} ${inner} 0 ${large} 0 ${c + inner * x} ${c - inner * y}Z` };
  });
  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <AnimatedPath animatedProps={path} fill={bg} testID="how-long-cover" />
    </Svg>
  );
}

/** Whether it is still opening, and how far round (0 to 1). Over by the clock, whatever the animation says. */
export function useOpening(opens: boolean): { opening: boolean; t: SharedValue<number> } {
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
  return { opening, t };
}

const styles = StyleSheet.create({ dim: { opacity: 0.3 } });
