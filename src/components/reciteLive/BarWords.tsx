import React, { useEffect, useRef, useState } from 'react';
import { I18nManager, LayoutChangeEvent, StyleSheet, Text, TextStyle, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { ARABIC_FULL_LINE, arabicFullV2 } from '../../theme/v2';
import type { BarWord } from '../../lib/reciteLive/view';
import { barLine, lineText, nextLine, ShownLine } from '../../lib/reciteLive/barLine';
import { drawnArabic } from '../../lib/recite/drawn';
import { CAPSULE_HEIGHT } from '../reader/PlayerCapsule';
import { toneFill } from './markColours';

/** The capsule's height inside its hairline border (at most half a point each side, on any screen). */
export const BAR_ROOM = CAPSULE_HEIGHT - 1;
/**
 * The words heard, every haraka whole (arabicFullV2): a 51 pt line inside the 52 pt capsule's border, which clips what
 * overflows it. So they grow with the text size only as far as the capsule holds them (at 20 pt, not at all), as the
 * bar itself doesn't grow; VoiceOver and TalkBack read them in full.
 */
export const BAR_WORDS_SIZE = 20;
export const BAR_WORDS_LINE = Math.ceil(BAR_WORDS_SIZE * ARABIC_FULL_LINE);
export const BAR_WORDS_MAX_SCALE = Math.max(1, BAR_ROOM / BAR_WORDS_LINE);
/** Asked for as it is drawn: what the theme gives can depend on the phone's text size, known once the app runs. */
export const barWords = (size = BAR_WORDS_SIZE): TextStyle => arabicFullV2(size, BAR_WORDS_MAX_SCALE);
const FULL = BAR_WORDS_SIZE;

/** How long a word waits to be measured before it is drawn anyway (a frame or two is usual). */
export const MEASURE_WAIT_MS = 150;
let measureWaitMs: number | null = MEASURE_WAIT_MS;
/**
 * Scenario tests wait for their own measurements (null: a word is never drawn unmeasured), and put the wait back with no
 * argument. Their timers are the real clock, so a slow run passed 150 ms between a word and its check and drew it
 * unmeasured (RECITE-35 on a CI shard, Dec 7 2026); the wait itself is BarWords.test's, on Jest's clock.
 */
export function setMeasureWaitForTests(ms: number | null = MEASURE_WAIT_MS): void {
  measureWaitMs = ms;
}

/** A text alone, off the screen, with all the room it wants: how wide the phone draws it. */
export function Measure({ text, style, maxScale, onWidth, testID = 'recite-measure' }: { text: string; style: TextStyle; maxScale: number; onWidth: (text: string, width: number) => void; testID?: string }) {
  return (
    <View style={styles.measure} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text
        key={text}
        style={[style, styles.measured]}
        numberOfLines={1}
        maxFontSizeMultiplier={maxScale}
        onLayout={(e) => onWidth(text, e.nativeEvent.layout.width)}
        testID={testID}
      >
        {text}
      </Text>
    </View>
  );
}

/** Each text's width as this phone draws it, kept while the app runs: the Qur'an's words come round again. */
const widths = new Map<string, number>();
const MAX_WIDTHS = 4000;
export function forgetBarWidthsForTests(): void {
  widths.clear();
}

/**
 * The last words said, in the bar (RECITE-35; Majd, Nov 29 2026: "if both fit then both should be shown"): both, or the
 * newest alone, whole. It has all the room the bar leaves beside the time, whatever its words, so nothing else moves as
 * they come; and a word is drawn only once its width is known (a frame or two, the words before it staying meanwhile), so
 * nothing is drawn one way and then another.
 */
export function BarWords({ words, room = 0 }: { words: readonly BarWord[]; /** The place's width as the bar knows it, before it is laid out. */ room?: number }) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [place, setPlace] = useState(room);
  const [, setMeasured] = useState(0);
  const key = (text: string) => `${Math.min(Math.max(fontScale, 1), BAR_WORDS_MAX_SCALE)}|${text}`;
  const widthOf = (text: string) => widths.get(key(text));
  const onWidth = (text: string, width: number) => {
    if (width <= 0 || widths.get(key(text)) === width) return;
    if (widths.size >= MAX_WIDTHS) widths.clear();
    widths.set(key(text), width);
    setMeasured((n) => n + 1);
  };
  const onPlace = (e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout;
    setPlace((p) => (Math.abs(p - width) < 0.5 ? p : width));
  };

  // Measured as they are drawn (WORD-2).
  const keyed = words.map((w) => ({ key: `${w.w}:${w.text}`, text: drawnArabic(w.text) }));
  const line = lineText(keyed.map((w) => w.text));
  const newest = keyed[keyed.length - 1]?.text ?? '';
  // What was shown last, and the words it was shown for.
  const last = useRef<{ shown: ShownLine; words: readonly BarWord[] } | null>(null);
  const next = nextLine(last.current?.shown ?? null, keyed, place, widthOf, FULL);
  if (next) last.current = { shown: next, words };

  // A word that isn't measured in time is drawn all the same: the newest, cut with "…" if it must be.
  const [late, setLate] = useState('');
  const waiting = next == null;
  useEffect(() => {
    if (!waiting || measureWaitMs == null) return undefined;
    const id = setTimeout(() => setLate(line), measureWaitMs);
    return () => clearTimeout(id);
  }, [waiting, line]);

  const held = next == null && late !== line ? last.current : null;
  const from = held ? held.words : words;
  const count = next ? next.count : held ? held.shown.count : late === line ? 1 : 0;
  const size = next ? next.size : held ? held.shown.size : FULL;
  const drawn = count > 0 ? from.slice(-count) : [];
  // Both texts' widths are asked for at once, so a line that turns out too wide isn't a second wait.
  const ask = place > 0 && barLine(keyed.map((w) => w.text), place, widthOf, FULL) == null ? [...new Set([line, newest])].filter((text) => widthOf(text) == null) : [];
  return (
    <View style={styles.place} onLayout={onPlace} testID="recite-words-place">
      {ask.map((text) => (
        <Measure key={text} text={text} style={barWords()} maxScale={BAR_WORDS_MAX_SCALE} onWidth={onWidth} />
      ))}
      <Text
        style={[barWords(size), styles.words]}
        numberOfLines={1}
        maxFontSizeMultiplier={BAR_WORDS_MAX_SCALE}
        testID="recite-words"
      >
        {drawn.map((w, i) => (
          <Text
            key={`${w.w}-${i}`}
            // A mistake is a highlight behind the word, as on the page; blue is only the word being said.
            style={{
              color: w.tone === 'current' ? palette.followInk : palette.text,
              backgroundColor: toneFill(palette, w.tone),
            }}
            testID={`recite-word-${w.tone}`}
          >
            {i > 0 ? ' ' : ''}
            {drawnArabic(w.text)}
          </Text>
        ))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // All the room there is, so the time beside it never moves with the words.
  place: { flex: 1, minWidth: 0, justifyContent: 'center' },
  // Right aligned in every language (React Native swaps left and right in RTL): the newest word's line starts by the pause,
  // and Arabic words too long for their place are cut at their end, with "…". Android drew them from the left, so their
  // first letters were cut too, with nothing to say so.
  words: { writingDirection: 'rtl', textAlign: I18nManager.isRTL ? 'left' : 'right' },
  measure: { position: 'absolute', top: 0, start: 0, width: 1000, opacity: 0 },
  measured: { alignSelf: 'flex-start' },
});
