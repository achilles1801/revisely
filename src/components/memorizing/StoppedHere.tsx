// "You stopped here" on the memorizing page (MEM-16, Revisely Dev; Majd, Dec 4 2026: "clicking memorize would take me to the page with
// the ayah(s) i memorized already highlighted with the you stopped here mark"): a small pill over the start of the first ayah not
// memorized after the ones that are, in the page's frame (bounds × scale; a page is 1024 wide in bounds). It takes no touches.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';
import type { Rect } from '../../lib/ayahBounds';
import { typeV2 } from '../../theme/v2';
import { Text } from '../v2/Text';

/** The width of a page in bounds space. */
const BOUNDS_WIDTH = 1024;
const PILL_HEIGHT = 20;

/** Where the pill sits: above the ayah's first line, its end at the ayah's start (the right in the mushaf), inside the page. */
export function stoppedHerePlace(rects: readonly Rect[], scale: number): { top: number; right: number } | null {
  const first = rects[0];
  if (!first) return null;
  return { top: Math.max(0, first.y0 * scale - PILL_HEIGHT - 2), right: Math.max(0, (BOUNDS_WIDTH - first.x1) * scale) };
}

export function StoppedHere({ rects, scale, label }: { rects: readonly Rect[]; scale: number; label: string }) {
  const { palette } = useTheme();
  const at = stoppedHerePlace(rects, scale);
  if (!at) return null;
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={label}
      style={[styles.pill, { top: at.top, right: at.right, backgroundColor: palette.primary }]}
      testID="memorizing-stopped-here"
    >
      <Text style={[typeV2.meta, styles.words, { color: palette.onPrimary }]} maxFontSizeMultiplier={1} allowFontScaling={false}>
        {t('activity.memorizing.page.stoppedHere')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { position: 'absolute', height: PILL_HEIGHT, paddingHorizontal: 8, borderRadius: PILL_HEIGHT / 2, justifyContent: 'center' },
  words: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
});
