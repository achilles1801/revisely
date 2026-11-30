import React, { useEffect, useRef } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { PROBE_SIZES, setMeasuredTextScale } from '../lib/textScale';

/** How long the splash waits for the phone's answer (a frame or two is usual) before showing the app without it. */
export const PROBE_WAIT_MS = 1000;

/**
 * Asks the phone how large it draws each of PROBE_SIZES (lib/textScale), before the first screen and off the screen: a text's
 * lineHeight is scaled exactly as its size is, so the height of one line of each is the answer, to the pixel.
 */
export function TextScaleProbe({ onDone }: { onDone: () => void }) {
  const drawn = useRef(new Map<number, number>());
  const done = useRef(false);
  const finish = (samples: [number, number][] | null) => {
    if (done.current) return;
    done.current = true;
    setMeasuredTextScale(samples);
    if (process.env.EXPO_PUBLIC_E2E === '1') {
      // eslint-disable-next-line no-console
      console.log(`[e2e] text scale ${samples ? samples.map(([sp, dp]) => `${sp}:${dp.toFixed(2)}`).join(' ') : 'not measured'}`);
    }
    onDone();
  };
  const onSize = (size: number, e: LayoutChangeEvent) => {
    const { height } = e.nativeEvent.layout;
    if (height <= 0) return;
    drawn.current.set(size, height);
    if (drawn.current.size === PROBE_SIZES.length) finish(PROBE_SIZES.map((s): [number, number] => [s, drawn.current.get(s) as number]));
  };
  useEffect(() => {
    const id = setTimeout(() => finish(null), PROBE_WAIT_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View style={styles.away} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="text-scale-probe">
      {PROBE_SIZES.map((size) => (
        <Text key={size} style={[styles.one, { lineHeight: size }]} onLayout={(e) => onSize(size, e)} testID={`text-scale-${size}`}>
          |
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  away: { position: 'absolute', top: 0, start: 0, opacity: 0, alignItems: 'flex-start' },
  // A letter smaller than any line, so the line alone is the text's height.
  one: { fontSize: 1 },
});
