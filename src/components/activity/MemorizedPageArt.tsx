// A real mushaf page for the Memorized picker and its preview (MEM-8): what is chosen in the page's one
// grey highlight behind the ink, what is already memorized faded. It is not the reader's pager and
// shares nothing with it but the page files: no audio, no recording, no verse menu. Its marks in the
// margin (a line per line of text, where they left off) are placed by lib/pageRoom: inside the page and
// clear of every word (READ-6). "You left off here" was a tag over the ayah's start until Dec 7 2026,
// which ran off the page's edge over the words at the end of a line, as "You stopped here" did.

import React, { useEffect, useMemo, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { ayahRects, versesOnPage, type Rect } from '../../lib/ayahBounds';
import { ayahKey, type AyahKey } from '../../lib/ayahKeys';
import { getMushafEdition } from '../../lib/mushafEdition';
import { marginMark } from '../../lib/pageRoom';
import { nativeRequestUrl } from '../../lib/devNetwork';
import { knownOffline } from '../../lib/networkState';
import { cachePage, getCachedPageUri } from '../../lib/pageCache';
import type { PageSize } from '../../lib/pageFit';
import { getQuranPageImageUrl, pageImageProps } from '../../lib/quranImages';
import { getReadPalette } from '../../theme/readPalette';
import { t } from '../../i18n';

/** The line in the margin, beside the page's text: its width in points, and how much of its line's height it spans. */
const MARGIN_LINE = 2;
const LINE_SPAN = 0.92;
/** How much of the sheet's colour lies over an ayah already memorized. */
const FADED = 0.6;

/** A small copy decodes at its own size on Android too (the reader's pages are drawn as decoded). */
const thumbImageProps = () => (Platform.OS === 'android' ? ({ resizeMethod: 'resize' } as const) : {});

/**
 * A page's image, for a drawing of the page outside the reader: the phone's copy when it has one, else it is fetched (and kept);
 * `onMissing` when it can't be had (not on the phone and no connection).
 */
export function usePageImageUri(page: number, onMissing?: () => void): string | null {
  const edition = getMushafEdition();
  const [uri, setUri] = useState<string | null>(() => getCachedPageUri(page, edition));

  useEffect(() => {
    if (uri) return;
    let live = true;
    cachePage(page, edition)
      .catch(() => null)
      .then((local) => {
        if (!live) return;
        if (local) setUri(local);
        else if (knownOffline()) onMissing?.();
        else setUri(nativeRequestUrl(getQuranPageImageUrl(page, undefined, edition)));
      });
    return () => {
      live = false;
    };
  }, [page, edition, uri, onMissing]);
  return uri;
}

export function MemorizedPageArt({
  page,
  size,
  memorized,
  chosen,
  thumb = false,
  leftOff = null,
  onMissing,
}: {
  page: number;
  size: PageSize;
  memorized: ReadonlySet<AyahKey>;
  chosen: ReadonlySet<AyahKey>;
  /** A preview's small copy. */
  thumb?: boolean;
  /** Where they left off, marked on the page until something is chosen. */
  leftOff?: AyahKey | null;
  /** The page can't be shown (not on the phone and no connection): the picker offers its list. */
  onMissing?: () => void;
}) {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  // The big page sits on the sheet itself (in dark, a black page was a box on it); a preview is a small page of its own.
  const paper = thumb ? read.pageBg : palette.sheet;
  const edition = getMushafEdition();
  const uri = usePageImageUri(page, onMissing);

  const { chosenRects, fadedRects, lines, leftOffRect } = useMemo(() => {
    const on: Rect[] = [];
    const faded: Rect[] = [];
    // One line in the margin per line of text; a line shared by a memorized ayah and a chosen one is chosen.
    const bands = new Map<number, { y0: number; y1: number; chosen: boolean }>();
    let tag: Rect | null = null;
    const band = (r: Rect, isChosen: boolean) => {
      const y = Math.round(r.y0);
      const had = bands.get(y);
      bands.set(y, { y0: r.y0, y1: r.y1, chosen: isChosen || had?.chosen === true });
    };
    for (const v of versesOnPage(page, edition)) {
      const key = ayahKey(v.sura, v.ayah);
      const rects = ayahRects(page, v.sura, v.ayah);
      if (key === leftOff) tag = rects[0] ?? null;
      if (chosen.has(key)) {
        on.push(...rects);
        rects.forEach((r) => band(r, true));
      } else if (memorized.has(key)) {
        faded.push(...rects);
        rects.forEach((r) => band(r, false));
      }
    }
    return { chosenRects: on, fadedRects: faded, lines: [...bands.values()], leftOffRect: tag as Rect | null };
  }, [page, edition, chosen, memorized, leftOff]);
  // Where they left off, until something is chosen: a mark in the margin beside its line, as "You stopped here" (READ-6).
  const leftOffMark = !thumb && leftOffRect && chosen.size === 0 ? marginMark(page, leftOffRect, size.scale, { edition }) : null;

  const box = (r: Rect) => ({
    left: r.x0 * size.scale,
    top: r.y0 * size.scale,
    width: (r.x1 - r.x0) * size.scale,
    height: (r.y1 - r.y0) * size.scale,
  });

  return (
    <View style={[styles.page, { width: size.width, height: size.height, backgroundColor: paper }]} pointerEvents="none">
      {chosenRects.map((r, i) => (
        <View key={i} testID="picker-chosen" style={[styles.rect, box(r), { backgroundColor: palette.highlight }]} />
      ))}
      {uri ? (
        <Image
          testID="picker-page-image"
          source={{ uri }}
          {...(thumb ? thumbImageProps() : pageImageProps())}
          fadeDuration={0}
          onError={() => onMissing?.()}
          style={[{ width: size.width, height: size.height }, read.pageTint != null && { tintColor: read.pageTint, opacity: 0.92 }]}
        />
      ) : null}
      {fadedRects.map((r, i) => (
        <View key={i} testID="picker-faded" style={[styles.rect, box(r), { backgroundColor: paper, opacity: FADED }]} />
      ))}
      {thumb
        ? null
        : lines.map((l) => {
            // Where they left off takes its line's place in the margin.
            if (leftOffMark && Math.round(l.y0) === Math.round(leftOffRect?.y0 ?? -1)) return null;
            const at = marginMark(page, l, size.scale, { width: MARGIN_LINE, ofLine: LINE_SPAN, edition });
            return at ? (
              <View
                key={l.y0}
                testID={l.chosen ? 'picker-line-chosen' : 'picker-line-faded'}
                style={[styles.rect, box(at), { backgroundColor: l.chosen ? palette.accentText : palette.separator }]}
              />
            ) : null;
          })}
      {leftOffMark ? (
        <View
          testID="picker-left-off"
          accessible
          accessibilityLabel={t('activity.pick.leftOffTag')}
          style={[styles.rect, box(leftOffMark), { borderRadius: ((leftOffMark.x1 - leftOffMark.x0) * size.scale) / 2, backgroundColor: palette.accentText }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Boxes are measured from the image's left edge, in either language.
  page: { direction: 'ltr', overflow: 'hidden' },
  rect: { position: 'absolute' },
});
