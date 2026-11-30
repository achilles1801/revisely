// How wide the phone draws a word of Amiri, as a share of its size: a mark's card sizes the words it shows by it (RECITE-37).
// A table of the letters' widths can't say: Amiri changes a letter's shape by its neighbours, up to half the size either way
// (measured with HarfBuzz on the Qur'an's 19,490 different words). So each is drawn alone, off the screen, once.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { arabicFullV2 } from '../../theme/v2';
import { drawnArabic } from '../../lib/recite/drawn';

const MEASURE_AT = 40;
/** How long a word waits to be measured before the card is drawn anyway (a frame or two is usual). */
export const MEASURE_WAIT_MS = 150;
/** Android draws voweled Amiri a little wider than it measures it (handbook/android.md). */
const SLACK = 1.06;
/** A word that couldn't be measured: no wider than this a letter. */
const LETTER_SHARE = 0.62;

const shares = new Map<string, number>();
const MAX_SHARES = 2000;

/** For tests: forget what was measured, or say what a word measures. */
export function forgetWordWidthsForTests(): void {
  shares.clear();
}
export function setWordWidthForTests(text: string, share: number): void {
  shares.set(text, share);
}

const SIGNS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7-\u06ED\u200C-\u200F]/;
const letters = (text: string) => [...text].filter((c) => !SIGNS.test(c)).length;

/** The room a word takes at `size`. */
export const wordWidth = (text: string, size: number) => Math.ceil((shares.get(text) ?? letters(text) * LETTER_SHARE) * SLACK * size);

/** The largest size, to the half point, a word is whole at in `room`, and no larger than `largest`. */
export function wordSizeIn(text: string, room: number, largest: number): number {
  const share = (shares.get(text) ?? letters(text) * LETTER_SHARE) * SLACK;
  return Math.max(8, Math.min(largest, Math.floor((2 * room) / share) / 2));
}

/** A word drawn alone, off the screen: how wide it is, asked for once drawn (MarkLineCard says why) and told. */
function Alone({ text, onWidth }: { text: string; onWidth: (width: number) => void }) {
  const ref = useRef<Text>(null);
  useLayoutEffect(() => {
    ref.current?.measure((_x, _y, width) => onWidth(width));
  });
  return (
    <Text
      ref={ref}
      style={[arabicFullV2(MEASURE_AT), styles.alone]}
      numberOfLines={1}
      allowFontScaling={false}
      onLayout={(e) => onWidth(e.nativeEvent.layout.width)}
      testID="mark-word-measure"
    >
      {drawnArabic(text)}
    </Text>
  );
}

/** Whether every word's width is known (or they have waited long enough), and what to draw meanwhile. */
export function useWordWidths(words: readonly string[]): { ready: boolean; measure: React.ReactNode } {
  const [, again] = useState(0);
  const ask = [...new Set(words)].filter((w) => !shares.has(w));
  const asking = ask.join('|');
  const [late, setLate] = useState('');
  useEffect(() => {
    if (!asking) return undefined;
    const id = setTimeout(() => setLate(asking), MEASURE_WAIT_MS);
    return () => clearTimeout(id);
  }, [asking]);
  const known = (text: string, width: number) => {
    if (width <= 0 || shares.has(text)) return;
    if (shares.size >= MAX_SHARES) shares.clear();
    shares.set(text, width / MEASURE_AT);
    again((n) => n + 1);
  };
  const measure = ask.length ? (
    <View style={styles.away} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ask.map((text) => (
        <Alone key={text} text={text} onWidth={(width) => known(text, width)} />
      ))}
    </View>
  ) : null;
  return { ready: ask.length === 0 || late === asking, measure };
}

const styles = StyleSheet.create({
  away: { position: 'absolute', top: 0, start: 0, width: 1200, opacity: 0 },
  alone: { alignSelf: 'flex-start' },
});
