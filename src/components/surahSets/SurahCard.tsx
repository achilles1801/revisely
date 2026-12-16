// A pick as a card (SEAL-2): gold once its surah is memorized; the one under way with its frame traced in gold as far as it has come,
// and its ayahs counted; one not started, an outline with its name. Small ones (in a row of a set) show only the Arabic name.

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { useReduceMotion } from '../../design/motion';
import { formatNumber, t } from '../../i18n';
import { surahName } from '../../lib/passages';
import { getSurah } from '../../lib/quranData';
import type { SurahCard as Card } from '../../lib/surahSets/model';
import { arabicV2, typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import { GOLD } from './Seal';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** How long the frame takes to fill to where it is (`fills`). */
const FILL_MS = 700;

/** The frame's inset from the card's edge, and its corner. */
const INSET = 8;
const CORNER = 7;
/**
 * The frame as one line that starts at the middle of its top and runs clockwise, and its length: a Rect's own start differs by
 * platform (iOS began mid right edge, Android at a corner going the other way), so the gold filled from different places (Dec 6 2026).
 */
export function framePath(width: number, height: number): { d: string; length: number } {
  const x = INSET;
  const y = INSET;
  const w = width - 2 * INSET;
  const h = height - 2 * INSET;
  const r = Math.min(CORNER, w / 2, h / 2);
  const mid = x + w / 2;
  const d = [
    `M${mid} ${y}`,
    `H${x + w - r}`,
    `A${r} ${r} 0 0 1 ${x + w} ${y + r}`,
    `V${y + h - r}`,
    `A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`,
    `H${x + r}`,
    `A${r} ${r} 0 0 1 ${x} ${y + h - r}`,
    `V${y + r}`,
    `A${r} ${r} 0 0 1 ${x + r} ${y}`,
    `H${mid}`,
  ].join(' ');
  return { d, length: 2 * (w + h) - 8 * r + 2 * Math.PI * r };
}

const r1 = (x: number) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
/** A length in pages for a counted string: `_one` only for exactly 1 page (0.5 and 1.5 take `_other`). */
export const pageCount = (x: number) => ({ count: r1(x), n: formatNumber(r1(x)) });

const tenth = (x: number) => Math.round(x * 10) / 10;
/**
 * How far along a surah is, in pages to a tenth (SEAL-3; Majd, Dec 4 2026: "can we track it by pages?"): anything memorized is at least
 * 0.1, and so is anything left. Counted by the surah's length; `fraction` is for a bar.
 */
export function pagesProgress(memorized: number, total: number): { done: string; total: string; left: string; count: number; fraction: number } {
  const whole = memorized >= total - 1e-9;
  const t1 = Math.max(0.1, tenth(total));
  const done = memorized <= 1e-9 ? 0 : whole ? t1 : Math.min(tenth(t1 - 0.1), Math.max(0.1, tenth(memorized)));
  const left = whole ? 0 : Math.max(0.1, tenth(t1 - done));
  return { done: formatNumber(done), total: formatNumber(t1), left: formatNumber(left), count: t1, fraction: total > 0 ? Math.min(1, memorized / total) : 0 };
}

/** "0.1 of 11.7 pages · 11.6 left". */
export const progressWords = (memorized: number, total: number) => {
  const p = pagesProgress(memorized, total);
  return t('surahSets.progress', { count: p.count, done: p.done, total: p.total, left: p.left });
};

/**
 * A pick's card (SEAL-2): gold once memorized; the surah he is memorizing (`active`, SEAL-3) glows, its frame traced in gold as far as
 * it is memorized; another started shows its trace quietly. `fills` (Memorization's "Collect and seal", MEM-21): the trace runs to where
 * it is as the card appears and as more is memorized, on the UI thread; at once with Reduce Motion.
 */
export function SurahCardView({ card, width, small, active, fills, onPress, testID }: { card: Card; width: number; small?: boolean; active?: boolean; fills?: boolean; onPress?: () => void; testID?: string }) {
  const { palette } = useTheme();
  const height = Math.round(width * 1.36);
  const now = !!active && !card.done;
  const traced = now || (card.started && !card.done);
  const name = surahName(card.surah);
  const arabic = getSurah(card.surah)?.nameArabic ?? '';
  const frac = card.pages > 0 ? card.memorized / card.pages : 0;
  const { d: frame, length: per } = framePath(width, height);
  const reduce = useReduceMotion();
  const shown = useSharedValue(fills ? 0 : frac);
  useEffect(() => {
    shown.value = fills && !reduce ? withTiming(frac, { duration: FILL_MS, easing: Easing.out(Easing.cubic) }) : frac;
  }, [frac, fills, reduce, shown]);
  const filling = useAnimatedProps(() => ({ strokeDashoffset: per * (1 - shown.value) }), [per]);
  const label = card.done
    ? t('surahSets.card.a11yDone', { surah: name })
    : now
      ? t('surahSets.card.a11yActive', { surah: name, count: pagesProgress(card.memorized, card.pages).count, done: pagesProgress(card.memorized, card.pages).done, total: pagesProgress(card.memorized, card.pages).total })
      : traced
        ? t('surahSets.card.a11yNow', { surah: name, count: pagesProgress(card.memorized, card.pages).count, done: pagesProgress(card.memorized, card.pages).done, total: pagesProgress(card.memorized, card.pages).total })
        : t('surahSets.card.a11yOff', { surah: name, ...pageCount(card.pages) });
  const face = card.done
    ? { backgroundColor: GOLD.card, borderColor: GOLD.frame, borderWidth: 1.5 }
    : now
      ? { backgroundColor: palette.raised, borderColor: palette.accentText, borderWidth: 1.5 }
      : { backgroundColor: palette.raised, borderColor: palette.outline, borderWidth: StyleSheet.hairlineWidth * 2 };
  const nameColor = card.done ? GOLD.top : traced ? palette.text : palette.secondary;
  const body = (
    <View style={[styles.card, { width, minHeight: small ? undefined : height, height: small ? height : undefined, borderRadius: small ? 7 : 12 }, face]}>
      {card.done && !small ? <View style={[styles.inner, { borderColor: GOLD.frameSoft }]} pointerEvents="none" /> : null}
      {traced && !small ? (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <LinearGradient id={`trace${card.surah}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={GOLD.hi} />
              <Stop offset="0.5" stopColor={GOLD.mid} />
              <Stop offset="1" stopColor={GOLD.lo} />
            </LinearGradient>
          </Defs>
          <Rect x={8} y={8} width={width - 16} height={height - 16} rx={7} fill="none" stroke={palette.outline} strokeWidth={1.4} />
          {fills ? (
            frac > 0 ? (
              <AnimatedPath d={frame} fill="none" stroke={`url(#trace${card.surah})`} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${per} ${per}`} animatedProps={filling} />
            ) : null
          ) : (
            <Path d={frame} fill="none" stroke={`url(#trace${card.surah})`} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${(per * frac).toFixed(1)} ${per}`} />
          )}
        </Svg>
      ) : null}
      <Text style={[arabicV2(small ? Math.min(13, (width - 6) / Math.max(arabic.length * 0.5, 1)) : width > 110 ? 28 : 22, 1.2), styles.center, { color: nameColor }]} maxFontSizeMultiplier={1.2} accessible={false}>
        {arabic}
      </Text>
      {small ? null : (
        <View style={styles.words}>
          <Text style={[typeV2.meta, styles.center, styles.strong, { color: card.done ? GOLD.top : traced ? palette.text : palette.secondary }]} maxFontSizeMultiplier={1.15}>
            {name}
          </Text>
          <Text style={[typeV2.meta, styles.center, { color: card.done ? GOLD.textSoft : now ? palette.accentText : palette.secondary, fontWeight: now ? '600' : '400' }]} maxFontSizeMultiplier={1.15}>
            {card.done
              ? t('surahSets.card.memorized')
              : traced
                ? t('surahSets.card.ofPages', { count: pagesProgress(card.memorized, card.pages).count, done: pagesProgress(card.memorized, card.pages).done, total: pagesProgress(card.memorized, card.pages).total })
                : t('surahSets.card.pages', pageCount(card.pages))}
          </Text>
        </View>
      )}
    </View>
  );
  return onPress ? (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID}>
      {body}
    </Tap>
  ) : (
    <View accessible accessibilityLabel={label} testID={testID}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 12, gap: 2 },
  inner: { position: 'absolute', top: 7, left: 7, right: 7, bottom: 7, borderRadius: 7, borderWidth: 1 },
  center: { textAlign: 'center' },
  strong: { fontWeight: '600' },
  words: { alignSelf: 'stretch', alignItems: 'center', gap: 1 },
});
