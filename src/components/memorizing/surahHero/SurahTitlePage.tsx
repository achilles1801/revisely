// "Surah as hero" (Revisely Dev): the page shown for a day with nothing memorized. Majd, Dec 7 2026: "if nothing was memorized on a
// day it should show a custom page with the surah i'm currently memorizing like "surah isra" in like a beautiful yet subtle manner on
// a page with a last memorized button that takes me to the last thing i memorized on that page plus moving the day to it as well
// below it". A blank page of the book: a thin gold frame, the surah's name in a cartouche as the mushaf heads a surah ("سورة
// الإسراء", Amiri), its name in the app's language under it, and Last memorized.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from '../../../context/ThemeContext';
import { currentLanguage, t } from '../../../i18n';
import { getSurah } from '../../../lib/quranData';
import { surahName } from '../../../lib/passages';
import { SEAL_GOLD } from '../../../theme/seal';
import { arabicV2, typeV2 } from '../../../theme/v2';
import { Tap } from '../../v2/Tap';
import { Text } from '../../v2/Text';

/** The page's corner, as the mushaf page's. */
const CORNER = 6;
/** The frame's two lines, inside the page's edge. */
const OUTER = 9;
const INNER = 13;

/** A cartouche for the name: a long band with pointed ends, as a printed mushaf heads a surah. */
function cartouche(x: number, y: number, w: number, h: number): string {
  const p = h / 2;
  return `M ${x + p} ${y} H ${x + w - p} L ${x + w} ${y + p} L ${x + w - p} ${y + h} H ${x + p} L ${x} ${y + p} Z`;
}

export function SurahTitlePage({ surah, width, height, onLast }: { surah: number; width: number; height: number; onLast?: () => void }) {
  const { palette, isDark } = useTheme();
  const gold = isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo;
  const line = isDark ? SEAL_GOLD.frame : SEAL_GOLD.lo;
  const arabic = `سورة ${getSurah(surah)?.nameArabic ?? ''}`; // i18n-ignore (the surah's name as the mushaf prints it)
  const bandW = Math.round(width * 0.8);
  const bandH = Math.round(Math.min(height * 0.16, bandW * 0.26));
  const bandX = Math.round((width - bandW) / 2);
  const bandY = Math.round(height * 0.3);
  const nameSize = Math.max(16, Math.min(30, Math.round(bandH * 0.52), Math.round(bandW / Math.max(4, arabic.length * 0.42))));
  // In Arabic the band already says it.
  const own = currentLanguage() === 'ar' ? null : t('activity.memorizing.hero.surahTitle', { surah: surahName(surah) });
  return (
    <View
      style={[styles.page, { width, height, backgroundColor: palette.fill, borderColor: palette.outline }]}
      accessible={false}
      testID="hero-title-page"
    >
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Rect x={OUTER} y={OUTER} width={width - 2 * OUTER} height={height - 2 * OUTER} rx={4} fill="none" stroke={line} strokeOpacity={0.55} strokeWidth={1} />
        <Rect x={INNER} y={INNER} width={width - 2 * INNER} height={height - 2 * INNER} rx={3} fill="none" stroke={line} strokeOpacity={0.3} strokeWidth={0.6} />
        <Path d={cartouche(bandX, bandY, bandW, bandH)} fill={gold} fillOpacity={isDark ? 0.07 : 0.06} stroke={line} strokeOpacity={0.7} strokeWidth={1} />
        <Path d={cartouche(bandX + 4, bandY + 4, bandW - 8, bandH - 8)} fill="none" stroke={line} strokeOpacity={0.35} strokeWidth={0.6} />
      </Svg>
      <View style={[styles.band, { top: bandY, left: bandX, width: bandW, height: bandH }]} pointerEvents="none">
        <Text style={[arabicV2(nameSize, 1), styles.center, { color: gold }]} maxFontSizeMultiplier={1} numberOfLines={1} accessibilityLabel={own ?? arabic} testID="hero-title-arabic">
          {arabic}
        </Text>
      </View>
      {own ? (
        <Text
          style={[typeV2.meta, styles.own, styles.center, { top: bandY + bandH + 12, color: gold }]}
          maxFontSizeMultiplier={1.3}
          numberOfLines={1}
          testID="hero-title-name"
        >
          {own}
        </Text>
      ) : null}
      {onLast ? (
        <View style={[styles.lastRow, { top: Math.round(height * 0.66) }]}>
          <Tap
            onPress={onLast}
            accessibilityRole="button"
            accessibilityHint={t('activity.memorizing.hero.lastHint')}
            hitSlop={8}
            style={[styles.last, { borderColor: line }]}
            testID="hero-last-memorized"
          >
            <Text style={[typeV2.meta, styles.lastText, { color: gold }]} maxFontSizeMultiplier={1.3} numberOfLines={1}>
              {t('activity.memorizing.hero.lastMemorized')}
            </Text>
          </Tap>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { borderRadius: CORNER, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  band: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  own: { position: 'absolute', start: INNER + 6, end: INNER + 6, letterSpacing: 1.2, opacity: 0.85 },
  lastRow: { position: 'absolute', start: 0, end: 0, alignItems: 'center' },
  last: { borderWidth: 1, borderRadius: 16, minHeight: 32, paddingHorizontal: 16, justifyContent: 'center' },
  lastText: { fontWeight: '600', letterSpacing: 0.3 },
});
