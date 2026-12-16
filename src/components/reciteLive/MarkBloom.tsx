import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Reanimated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { QuranWords } from '../../lib/recite/quranWords';
import type { Mark } from '../../lib/reciteLive/contract';
import { markHighlight } from '../../lib/reciteLive/geometry';
import { washOf } from '../../lib/reciteLive/wash';
import { BLOOM_MS, BLOOM_SCALE } from '../../lib/reciteLive/bloom';
import { shownGroup } from './markColours';

/**
 * A new mistake's bloom (RECITE-42, Revisely Dev): its wash's shape in its firm colour grows out from the word and fades,
 * once, as the mark lands. A mark comes about 3 s after its word, a few words behind the reciter, and its sound (RECITE-15)
 * sent the eye hunting for a still wash: the motion shows where. The wash itself is drawn as always, under it; nothing of
 * it changes, so a bloom that a busy frame loses (Android can) leaves the page as it would be without one.
 */
function Bloom({ box, scale, colour, testID }: { box: ReturnType<typeof markHighlight>; scale: number; colour: string; testID: string }) {
  const { core, spread, soft } = washOf(box);
  const height = (core.y1 - core.y0) * scale;
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withTiming(1, { duration: BLOOM_MS, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.Never });
    // Once, as it mounts: the shared value is the same each render on a phone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: 0.9 * (1 - grow.value),
    transform: [{ scale: 1 + (BLOOM_SCALE - 1) * grow.value }],
  }));
  // The fade and the growth on a view of their own, the wash and its glow inside it: on an iPhone the glow (a boxShadow)
  // on the animated view itself didn't fade with it, and stayed on the page as a black pill in an amber ring once the
  // wash had gone (Majd's Dev take, Dec 11 2026, a hidden page between 21:74 and 21:75).
  return (
    <Reanimated.View
      testID={testID}
      pointerEvents="none"
      style={[styles.abs, { left: core.x0 * scale, top: core.y0 * scale, width: (core.x1 - core.x0) * scale, height }, style]}
    >
      <View
        testID={`${testID}-wash`}
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: height / 2,
            backgroundColor: colour,
            boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: soft * scale, spreadDistance: spread * scale, color: colour }],
          },
        ]}
      />
    </Reanimated.View>
  );
}

/** The blooms on `page`: one for each of `marks` (the new mistakes, lib/reciteLive/bloom) on it, behind the ink. */
export function MarkBlooms({
  page,
  scale,
  words,
  marks,
  colourOf,
}: {
  page: number;
  scale: number;
  words: QuranWords;
  marks: readonly Mark[];
  colourOf: (m: Mark) => string;
}) {
  const here = marks.filter((m) => words.pageOf(m.w) === page);
  if (here.length === 0) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {here.map((m) => (
        <Bloom key={m.id} box={markHighlight(words, m)} scale={scale} colour={colourOf(m)} testID={`mark-bloom-${shownGroup(m)}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ abs: { position: 'absolute' } });
