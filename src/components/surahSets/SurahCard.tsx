// A pick as a card (SEAL-2): gold once its surah is memorized; the one under way with its frame traced in gold as far as it has come,
// and its ayahs counted; one not started, an outline with its name. Small ones (in a row of a set) show only the Arabic name.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { formatNumber, t } from '../../i18n';
import { surahName } from '../../lib/passages';
import { getSurah } from '../../lib/quranData';
import type { SurahCard as Card } from '../../lib/surahSets/model';
import { arabicV2, typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import { GOLD } from './Seal';

const r1 = (x: number) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
/** A length in pages for a counted string: `_one` only for exactly 1 page (0.5 and 1.5 take `_other`). */
export const pageCount = (x: number) => ({ count: r1(x), n: formatNumber(r1(x)) });

/**
 * A pick's card (SEAL-2): gold once memorized; the surah he is memorizing (`active`, SEAL-3) glows, its frame traced in gold as far as
 * it is memorized; another started shows its trace quietly.
 */
export function SurahCardView({ card, width, small, active, onPress, testID }: { card: Card; width: number; small?: boolean; active?: boolean; onPress?: () => void; testID?: string }) {
  const { palette } = useTheme();
  const height = Math.round(width * 1.36);
  const now = !!active && !card.done;
  const traced = now || (card.started && !card.done);
  const name = surahName(card.surah);
  const arabic = getSurah(card.surah)?.nameArabic ?? '';
  const frac = card.pages > 0 ? card.memorized / card.pages : 0;
  const per = 2 * (width - 16 + height - 16);
  const label = card.done
    ? t('surahSets.card.a11yDone', { surah: name })
    : now
      ? t('surahSets.card.a11yActive', { surah: name, done: formatNumber(card.memorizedAyahs), count: formatNumber(card.ayahs) })
      : traced
        ? t('surahSets.card.a11yNow', { surah: name, done: formatNumber(card.memorizedAyahs), count: formatNumber(card.ayahs) })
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
          <Rect x={8} y={8} width={width - 16} height={height - 16} rx={7} fill="none" stroke={`url(#trace${card.surah})`} strokeWidth={3} strokeLinecap="round" strokeDasharray={`${(per * frac).toFixed(1)} ${per}`} />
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
                ? t('surahSets.card.ofAyahs', { done: formatNumber(card.memorizedAyahs), count: formatNumber(card.ayahs) })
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
