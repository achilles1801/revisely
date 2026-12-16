// "You stopped here" on the memorizing page (MEM-16, Revisely Dev; Majd, Dec 4 2026: "clicking memorize would take me to the page with
// the ayah(s) i memorized already highlighted with the you stopped here mark"): a mark in the page's margin beside the line where the
// first ayah not memorized after the ones that are begins, in the page's frame (bounds × scale). VoiceOver reads it as "You stopped
// here: <the ayah>". It takes no touches.
//
// Until Dec 7 2026 it was a pill with the words, over the ayah's start: on page 284 it ran off the screen over وَمَنْ أَرَادَ (Majd:
// "found another bug on the mushaf where the text gets cut off"). Nothing with words fits on a page without covering some, so it is
// placed by lib/pageRoom, which keeps everything on a page inside it and clear of every word (READ-6).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import type { Rect } from '../../lib/ayahBounds';
import { marginMark } from '../../lib/pageRoom';

/** Where the mark sits (bounds space): in the margin beside the ayah's first line on the page; null with no lines. */
export function stoppedHereMark(page: number, rects: readonly Rect[], scale: number): Rect | null {
  const first = rects[0];
  return first ? marginMark(page, first, scale) : null;
}

export function StoppedHere({ page, rects, scale, label }: { page: number; rects: readonly Rect[]; scale: number; label: string }) {
  const { palette } = useTheme();
  const at = stoppedHereMark(page, rects, scale);
  if (!at) return null;
  const width = (at.x1 - at.x0) * scale;
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityLabel={label}
      style={[
        styles.mark,
        { left: at.x0 * scale, top: at.y0 * scale, width, height: (at.y1 - at.y0) * scale, borderRadius: width / 2, backgroundColor: palette.primary },
      ]}
      testID="memorizing-stopped-here"
    />
  );
}

const styles = StyleSheet.create({
  mark: { position: 'absolute' },
});
