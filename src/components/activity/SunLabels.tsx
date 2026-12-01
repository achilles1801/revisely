// The few words on the sun (ACT-57; lib/sunLabels says which and where). The dial's numbers go round with the sun and stay upright: each
// is moved on the UI thread and none is drawn again, so they are outside the views that turn (textures on Android). Near the mark,
// beside what is lit and where it would leave the box, a number isn't there. The words are there at rest, and gone while anything is lit (the page's own words say it).

import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';
import { dialByMark, dialFits, dialHalf, dialLabels, dialRadius, LABEL_MOST, LABEL_SIZE, restLabels, type DialLabel, type SunLabel } from '../../lib/sunLabels';
import type { SunDrawing } from '../../lib/sunDrawing';
import { shortest } from '../../lib/sunMove';
import type { SunFrame, SunPage } from '../../lib/sunView';
import { NONE } from './sunParts';

/** A number this far beside what is lit gives way to it (in turns): its length reaches past the numbers. */
const LIT_ROOM = 6 / 360;

export interface SunLabelsProps {
  drawing: SunDrawing;
  pages: readonly SunPage[];
  days: number;
  frame: SunFrame;
  fontScale: number;
  lit: SharedValue<number>;
  turned: SharedValue<number>;
  mark: boolean;
  still: boolean;
  /** The opening's clock while it opens: they come in with its last part. */
  opening: SharedValue<number> | null;
  color: string;
}

export const SunLabels = React.memo(function SunLabels({
  drawing,
  pages,
  days,
  frame,
  fontScale,
  lit,
  turned,
  mark,
  still,
  opening,
  color,
}: SunLabelsProps) {
  const scale = Math.min(Math.max(1, fontScale), LABEL_MOST);
  const { layout } = drawing;
  const dial = useMemo(() => dialLabels(layout, pages, days, frame, scale), [layout, pages, days, frame, scale]);
  const words = useMemo(() => restLabels(layout, pages, days, frame, dial, scale), [layout, pages, days, frame, dial, scale]);
  const units = useMemo(
    () => layout.units.map((u) => [(u.arc.from + u.arc.to) / 2, Math.max(2 / 360, (u.arc.to - u.arc.from) / 2)] as const),
    [layout],
  );
  const tall = LABEL_SIZE * scale * 1.4;
  const style = [styles.text, { color, fontSize: LABEL_SIZE * scale, lineHeight: tall, height: tall }];
  const atRest = useAnimatedStyle(() => ({
    opacity: withTiming(lit.value === NONE && Math.abs(shortest(turned.value)) < 1e-6 ? 1 : 0, { duration: still ? 0 : 120 }),
  }));
  return (
    <Coming opening={opening}>
      {dial.map((label) => (
        <DialNumber key={label.key} label={label} frame={frame} units={units} lit={lit} turned={turned} mark={mark} tall={tall} style={style} />
      ))}
      <Animated.View style={[styles.fill, atRest]}>
        {words.map((label) => (
          <Word key={label.key} label={label} frame={frame} style={style} />
        ))}
      </Animated.View>
    </Coming>
  );
});

export function Coming({ opening, children }: { opening: SharedValue<number> | null; children: React.ReactNode }) {
  // Two views, not one with a style that ends: it rests where React lays it out (SCHED-9).
  return opening ? <Fading t={opening}>{children}</Fading> : <View style={styles.fill}>{children}</View>;
}
function Fading({ t, children }: { t: SharedValue<number>; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, (t.value - 0.72) / 0.28)) }));
  return <Animated.View style={[styles.fill, style]}>{children}</Animated.View>;
}

/** Text in the middle of the box's width, moved to its place: the same in both directions (left and right change places in Arabic). */
export function DialNumber({
  label,
  frame,
  units,
  lit,
  turned,
  mark,
  tall,
  style,
}: {
  label: DialLabel;
  frame: SunFrame;
  units: readonly (readonly [number, number])[];
  lit: SharedValue<number>;
  turned: SharedValue<number>;
  mark: boolean;
  tall: number;
  style: object;
}) {
  const { size, mirrored } = frame;
  const { turn, text } = label;
  const sign = mirrored ? -1 : 1;
  const place = useAnimatedStyle(() => {
    const a = (turn + turned.value) * 2 * Math.PI;
    const radius = dialRadius(label, turned.value);
    return { transform: [{ translateX: sign * radius * Math.sin(a) }, { translateY: size / 2 - radius * Math.cos(a) }] };
  });
  const shown = useAnimatedStyle(() => {
    const unit = lit.value > 0 ? units[lit.value - 1] : undefined;
    const beside = unit != null && Math.abs(shortest(turn - unit[0])) < unit[1] + LIT_ROOM + dialHalf(label);
    const gone = beside || (mark && dialByMark(label, turned.value)) || !dialFits(label, size, turned.value);
    return { opacity: withTiming(gone ? 0 : 1, { duration: 120 }) };
  });
  return (
    <Animated.View style={[styles.at, place]}>
      {/* As tall as its text: a view with no height, in one that is none tall, is none tall, and the text hangs below its place. */}
      <Animated.View style={[shown, { height: tall }]}>
        <Text allowFontScaling={false} numberOfLines={1} style={style} testID={`sun-dial-${label.key}`}>
          {text}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

export function Word({ label, frame, style }: { label: SunLabel; frame: SunFrame; style: object }) {
  return (
    <View style={[styles.at, { transform: [{ translateX: label.x - frame.size / 2 }, { translateY: label.y }] }]}>
      <Text allowFontScaling={false} numberOfLines={1} style={style} testID={`sun-word-${label.key}`}>
        {label.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, start: 0, end: 0, bottom: 0 },
  at: { position: 'absolute', top: 0, start: 0, end: 0, height: 0, justifyContent: 'center' },
  text: { textAlign: 'center', fontWeight: '500' },
});
