// The line a mark's word is on, from the page itself, enlarged (RECITE-37; Majd, Nov 29 2026, board B: "Your page's own word,
// enlarged: Chosen"): the print they memorized from, the word's wash behind its ink as on the page, the line's ends fading
// out, and none of the ink of the lines above and below.

import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../context/ThemeContext';
import { getReadPalette } from '../../theme/readPalette';
import { BOUNDS_WIDTH, PAGE_IMAGE_ASPECT, type Rect } from '../../lib/ayahBounds';
import { pageImageProps } from '../../lib/quranImages';
import { drawnArabic } from '../../lib/recite/drawn';
import { lineCovers } from '../../lib/recite/lineInk';
import type { QuranWords } from '../../lib/recite/quranWords';
import type { Mark } from '../../lib/reciteLive/contract';
import { expectedPhrase } from '../../lib/reciteLive/describe';
import { markHighlight, wordBox } from '../../lib/reciteLive/geometry';
import { Phrase } from './MarkParts';
import { usePageImage } from './usePageImage';
import { Wash } from './Wash';

/** How much of the strip fades at each end. */
const FADE = 0.16;
const ENDS = { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } };

/** A colour (#RRGGBB) seen through to nothing: a gradient to 'transparent' goes by black on iOS. */
const clear = (hex: string) => `${hex}00`;

/** The strip's window on the page, in bounds space: the word in its middle. */
export function stripWindow(box: Rect, width: number, height: number, zoom: number): Rect {
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  return { x0: cx - width / 2 / zoom, x1: cx + width / 2 / zoom, y0: cy - height / 2 / zoom, y1: cy + height / 2 / zoom };
}

export function PageLineStrip({
  words,
  mark,
  fill,
  width,
  height,
  zoom,
}: {
  words: QuranWords;
  mark: Mark;
  fill: string;
  /** The strip's size, borders included, and the points a unit of the page takes (bounds space is 1024 wide). */
  width: number;
  height: number;
  zoom: number;
}) {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const page = words.pageOf(mark.w);
  const line = words.lineOf(mark.w);
  const { uri, missing } = usePageImage(page);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const view = useMemo(() => stripWindow(wordBox(words, mark.w), width, height, zoom), [words, mark.w, width, height, zoom]);
  // A little past the window, so no cover's edge is the strip's.
  const covers = useMemo(() => lineCovers(words, page, line, { x0: view.x0 - 2, x1: view.x1 + 2, y0: view.y0 - 2, y1: view.y1 + 2 }), [words, page, line, view]);
  const phrase = expectedPhrase(words, mark).map((p) => ({ ...p, text: drawnArabic(p.text) }));
  if (missing || (uri != null && failed === uri)) {
    // No image of the page (not downloaded, no connection): its words in the app's own Arabic.
    return (
      <View style={[styles.words, { borderColor: palette.separator, backgroundColor: read.pageBg }]} testID="mark-line-words">
        <Phrase parts={phrase} fill={fill} />
      </View>
    );
  }
  const highlight = markHighlight(words, mark);
  const wash = <Wash box={highlight} scale={zoom} colour={fill} testID="mark-line-wash" />;
  const imageWidth = BOUNDS_WIDTH * zoom;
  return (
    <View
      style={[styles.strip, { width, height, borderColor: palette.separator, backgroundColor: read.pageBg }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={phrase.map((p) => p.text).join(' ')}
      testID="mark-line"
    >
      {/* The page's frame, moved so the word is in the middle. Drawn at once, the wash with the ink (onLoad). */}
      <View style={[styles.abs, { left: -view.x0 * zoom, top: -view.y0 * zoom, opacity: uri != null && drawn === uri ? 1 : 0 }]} pointerEvents="none" testID="mark-line-page">
        {wash}
        {uri != null ? (
          <Image
            testID="mark-line-image"
            source={{ uri }}
            {...pageImageProps()}
            fadeDuration={0}
            onLoad={() => setDrawn(uri)}
            onError={() => setFailed(uri)}
            style={[styles.abs, { left: 0, top: 0, width: imageWidth, height: imageWidth / PAGE_IMAGE_ASPECT }, read.pageTint != null && { tintColor: read.pageTint, opacity: 0.92 }]}
          />
        ) : null}
        {/* Over the other lines' ink, the strip's ground as it is there: the page's colour with the wash's soft edge, so a
            cover never shows as an edge across it. */}
        {covers.map((c, i) => (
          <View
            key={i}
            testID="mark-line-cover"
            style={[styles.cover, { left: c.x0 * zoom, top: c.y0 * zoom, width: (c.x1 - c.x0) * zoom, height: (c.y1 - c.y0) * zoom, backgroundColor: read.pageBg }]}
          >
            <View style={[styles.abs, { left: -c.x0 * zoom, top: -c.y0 * zoom }]}>
              <Wash box={highlight} scale={zoom} colour={fill} />
            </View>
          </View>
        ))}
      </View>
      {/* A fade at each end, never one across with its middle clear: drawn under the strip's rounded corners in a
          right-to-left layout, that one took Android's emulator down (its renderer, on the host; handbook/dev-stack.md). */}
      <LinearGradient style={[styles.fade, { left: 0 }]} colors={[read.pageBg, clear(read.pageBg)]} start={ENDS.start} end={ENDS.end} pointerEvents="none" testID="mark-line-fade" />
      <LinearGradient style={[styles.fade, { right: 0 }]} colors={[clear(read.pageBg), read.pageBg]} start={ENDS.start} end={ENDS.end} pointerEvents="none" testID="mark-line-fade" />
    </View>
  );
}

const styles = StyleSheet.create({
  // The page is the same in every language: left is left inside it.
  strip: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', direction: 'ltr' },
  words: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 4 },
  abs: { position: 'absolute' },
  cover: { position: 'absolute', overflow: 'hidden' },
  fade: { position: 'absolute', top: 0, bottom: 0, width: `${FADE * 100}%` },
});
