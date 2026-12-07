// "Surah as hero" (Revisely Dev, the Memorization page picker): one page of the surah as the mushaf prints it, the ink of every ayah
// in quiet grey and the ayahs memorized in gold, the next one marked, the pages memorized whole stacked either side as gilt edges.
// The page is the reader's own image, drawn twice: tinted grey, and tinted gold inside each memorized ayah's boxes (lib/ayahBounds).
// A box being written sweeps in from its start (the right: the mushaf reads right to left), on the UI thread, from one shared value;
// a picked day's portion lights up the same way (Majd, Dec 7 2026), a wash behind its lines and its gold brightening as it goes.

import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Rect as SvgRect } from 'react-native-svg';
import { useTheme } from '../../../context/ThemeContext';
import { useReduceMotion } from '../../../design/motion';
import { pageAspect, type Rect } from '../../../lib/ayahBounds';
import type { AyahKey } from '../../../lib/ayahKeys';
import { edgesOf, pageAyahs, sweepOf } from '../../../lib/memorizing/surahHero';
import { pageImageProps } from '../../../lib/quranImages';
import { SEAL_GOLD } from '../../../theme/seal';
import { usePageImage } from '../../reciteLive/usePageImage';

/** The page's margin inside its card. */
export const INK_PAD = 8;
/** How far each edge of the pages either side stands out, and the most drawn a side. */
export const EDGE = 3;
export const MOST_EDGES = 12;
/** The page's corner. */
const CORNER = 6;
/** Gold that isn't the picked day's, while a day's portion is lit; the portion's own before it lights. */
const QUIET = 0.5;
/** The wash behind a lit portion's lines. */
const WASH = { dark: 0.2, light: 0.16 } as const;

/** How a box of gold is drawn: whole; written in as `gild` passes it; or lit up as `light` passes it. */
type BoxMode = 'still' | 'write' | 'light';

/** The page card's size for a height: the print's shape inside its margin. */
export function pageSize(height: number): { width: number; height: number } {
  const inkH = Math.max(40, height - 2 * INK_PAD);
  return { width: Math.round(inkH * pageAspect() + 2 * INK_PAD), height: Math.round(inkH + 2 * INK_PAD) };
}

/** The page's height that fits a width with the edges either side, and at most `most`. */
export function pageHeightFor(width: number, most: number): number {
  const inkW = width - 2 * MOST_EDGES * EDGE - 2 * INK_PAD;
  return Math.min(most, Math.round(inkW / pageAspect() + 2 * INK_PAD));
}

const clamp01 = (x: number) => {
  'worklet';
  return x < 0 ? 0 : x > 1 ? 1 : x;
};

/**
 * One box of an ayah in gold: its part of the page tinted gold. Being written, it comes in from its start as `sweep` passes it; a
 * picked day's, it has a wash behind it, and lit, the wash and the gold's brightness come in from its start the same way.
 */
function GoldBox({
  r,
  zoom,
  inkW,
  inkH,
  uri,
  tint,
  base,
  glowing,
  wash,
  mode,
  sweep,
  start,
  len,
  page,
  lightPage,
  testID,
}: {
  r: Rect;
  zoom: number;
  inkW: number;
  inkH: number;
  uri: string | null;
  tint: string;
  /** Its opacity when still: quieter while another portion is lit. */
  base: number;
  /** One of the picked day's: the wash behind it. */
  glowing: boolean;
  wash: number;
  mode: BoxMode;
  sweep: SharedValue<number>;
  start: number;
  len: number;
  /** Its page, and the page lighting up now (lit unless it is this one). */
  page: number;
  lightPage?: SharedValue<number>;
  testID?: string;
}) {
  const w = (r.x1 - r.x0) * zoom;
  const h = (r.y1 - r.y0) * zoom;
  /** How far in it is: 1 when still, or lit while another page lights. */
  const reach = (): number => {
    'worklet';
    if (mode === 'still' || (mode === 'light' && lightPage?.value !== page)) return 1;
    return clamp01((sweep.value - start) / len);
  };
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: mode === 'write' ? (1 - reach()) * w : 0 }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ translateX: mode === 'write' ? -(1 - reach()) * w : 0 }] }));
  const box = useAnimatedStyle(() => ({ opacity: mode === 'light' ? QUIET + (1 - QUIET) * reach() : base }));
  const washIn = useAnimatedStyle(() => {
    const f = reach();
    return { transform: [{ translateX: ((1 - f) * w) / 2 }, { scaleX: f }] };
  });
  const pen = useAnimatedStyle(() => {
    const f = reach();
    return { opacity: f > 0 && f < 1 ? 1 : 0, transform: [{ translateX: (1 - f) * w - 1 }] };
  });
  return (
    <Animated.View style={[styles.box, { left: r.x0 * zoom, top: r.y0 * zoom, width: w, height: h }, box]} pointerEvents="none" testID={testID}>
      {glowing ? <Animated.View style={[StyleSheet.absoluteFill, styles.wash, { backgroundColor: tint, opacity: wash }, washIn]} testID={testID ? `${testID}-wash` : undefined} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, styles.clip, slide]}>
        <Animated.View style={[styles.box, { left: -r.x0 * zoom, top: -r.y0 * zoom, width: inkW, height: inkH }, back]}>
          {uri != null ? (
            <Image source={{ uri }} {...pageImageProps()} fadeDuration={0} style={{ width: inkW, height: inkH, tintColor: tint }} />
          ) : (
            // No image of the page: the line itself, as a bar.
            <View style={[styles.bar, { left: r.x0 * zoom + 1, top: r.y0 * zoom + h * 0.36, width: Math.max(1, w - 2), height: h * 0.28, backgroundColor: tint }]} />
          )}
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.pen, { height: h * 0.7, top: h * 0.15, backgroundColor: SEAL_GOLD.hi }, pen]} />
    </Animated.View>
  );
}

/** The next ayah's start: a thin bar in the accent just inside it (clear of the marker before it), breathing. */
function Cursor({ r, zoom, inkW, color }: { r: Rect; zoom: number; inkW: number; color: string }) {
  const reduce = useReduceMotion();
  const breathe = useSharedValue(1);
  useEffect(() => {
    if (reduce) return undefined;
    breathe.value = withRepeat(withSequence(withTiming(0.35, { duration: 900 }), withTiming(1, { duration: 900 })), -1);
    return () => cancelAnimation(breathe);
  }, [reduce, breathe]);
  const style = useAnimatedStyle(() => ({ opacity: breathe.value }));
  const h = (r.y1 - r.y0) * zoom;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.cursor, { left: Math.max(0, Math.min(inkW - 2.5, r.x1 * zoom - 3.5)), top: r.y0 * zoom + h * 0.1, height: h * 0.8, backgroundColor: color }, style]}
      testID="hero-cursor"
    />
  );
}

export interface HeroPageProps {
  page: number;
  surah: number;
  /** The page card's size (pageSize). */
  width: number;
  height: number;
  /** The ayahs drawn in gold. */
  gold: ReadonlySet<AyahKey>;
  /** Being written now, in order, as far as `gild` (bounds units along their boxes) has come. */
  fresh: readonly AyahKey[];
  gild: SharedValue<number>;
  /** A picked day's portion (or, with none picked, the latest): a wash behind it, and the rest of the gold quieter. */
  glow: ReadonlySet<AyahKey> | null;
  /** The portion lights up on this page, while `lightPage` is it, as far as `light` (bounds units along its boxes) has come. */
  light?: SharedValue<number>;
  lightPage?: SharedValue<number>;
  /** The next ayah to memorize, marked where it starts. */
  cursor: AyahKey | null;
}

/** The page card: the print's ink, grey and gold. */
export function HeroPage({ page, surah, width, height, gold, fresh, gild, glow, light, lightPage, cursor }: HeroPageProps) {
  const { palette, isDark } = useTheme();
  const { uri, missing } = usePageImage(page);
  const [failed, setFailed] = useState<string | null>(null);
  const image = uri != null && failed !== uri && !missing ? uri : null;
  const inkW = width - 2 * INK_PAD;
  const inkH = height - 2 * INK_PAD;
  const zoom = inkW / 1024;
  const goldInk = isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo;
  const greyInk = palette.secondary;
  const ayahs = useMemo(() => pageAyahs(page, surah, gold), [page, surah, gold]);
  const freshSet = useMemo(() => new Set(fresh), [fresh]);
  // The boxes being written, in reading order, and where each starts on the sweep.
  const sweep = useMemo(() => {
    const rects: { key: AyahKey; r: Rect }[] = [];
    for (const k of fresh) for (const a of ayahs) if (a.key === k) for (const r of a.rects) rects.push({ key: k, r });
    const { starts } = sweepOf(rects.map((x) => x.r));
    const at = new Map<Rect, number>();
    rects.forEach((x, i) => at.set(x.r, starts[i]));
    return at;
  }, [fresh, ayahs]);
  // The portion's boxes on this page, in reading order, and where each starts as it lights.
  const lit = useMemo(() => {
    const rects = glow ? ayahs.filter((a) => glow.has(a.key)).flatMap((a) => a.rects) : [];
    const { starts } = sweepOf(rects);
    const at = new Map<Rect, number>();
    rects.forEach((r, i) => at.set(r, starts[i]));
    return at;
  }, [glow, ayahs]);
  const next = cursor != null ? ayahs.find((a) => a.key === cursor && a.rects.length > 0) : undefined;
  // Another surah's ayah of the portion, on a page two share: in gold with it, not set back.
  const golden = (a: (typeof ayahs)[number]) => a.state === 'gold' || (a.state === 'other' && glow?.has(a.key) === true && gold.has(a.key));
  return (
    <View
      style={[styles.page, { width, height, backgroundColor: palette.fill, borderColor: palette.outline }]}
      testID="hero-page"
    >
      <View style={[styles.ink, { left: INK_PAD, top: INK_PAD, width: inkW, height: inkH }]}>
        {image ? (
          <Image
            source={{ uri: image }}
            {...pageImageProps()}
            fadeDuration={0}
            onError={() => setFailed(image)}
            style={{ width: inkW, height: inkH, tintColor: greyInk, opacity: 0.85 }}
            testID="hero-page-image"
          />
        ) : (
          // No image (not downloaded, no connection): every line of every ayah as a quiet bar.
          ayahs.flatMap((a) => a.rects.map((r, i) => (
            <View key={`g${a.key}-${i}`} style={[styles.bar, { left: r.x0 * zoom + 1, top: r.y0 * zoom + (r.y1 - r.y0) * zoom * 0.36, width: Math.max(1, (r.x1 - r.x0) * zoom - 2), height: (r.y1 - r.y0) * zoom * 0.28, backgroundColor: greyInk, opacity: 0.5 }]} />
          )))
        )}
        {/* Another surah sharing the page, set back. */}
        {ayahs
          .filter((a) => a.state === 'other' && !golden(a))
          .flatMap((a) => a.rects.map((r, i) => (
            <View key={`o${a.key}-${i}`} style={[styles.box, { left: r.x0 * zoom, top: r.y0 * zoom, width: (r.x1 - r.x0) * zoom, height: (r.y1 - r.y0) * zoom, backgroundColor: palette.fill, opacity: 0.6 }]} />
          )))}
        {ayahs.flatMap((a) => {
          const writing = freshSet.has(a.key);
          if (!golden(a) && !writing) return [];
          const glowing = glow?.has(a.key) === true;
          const mode: BoxMode = writing ? 'write' : glowing && light && lightPage ? 'light' : 'still';
          return a.rects.map((r, i) => (
            <GoldBox
              key={`${a.key}-${i}`}
              r={r}
              zoom={zoom}
              inkW={inkW}
              inkH={inkH}
              uri={image}
              tint={goldInk}
              base={glow && !glowing ? QUIET : 1}
              glowing={glowing}
              wash={isDark ? WASH.dark : WASH.light}
              mode={mode}
              sweep={mode === 'light' && light ? light : gild}
              page={page}
              lightPage={lightPage}
              start={(mode === 'light' ? lit.get(r) : sweep.get(r)) ?? 0}
              len={Math.max(1, r.x1 - r.x0)}
              testID={i === 0 ? `hero-gold-${a.key}` : undefined}
            />
          ));
        })}
        {next && fresh.length === 0 ? <Cursor r={next.rects[0]} zoom={zoom} inkW={inkW} color={palette.primary} /> : null}
      </View>
    </View>
  );
}

/** The pages either side of the one shown, as edges: before it on the right (a mushaf's pages read lie there), after it on the left. */
export function PageEdges({ gilt, at, x, y, width, height }: { gilt: readonly boolean[]; at: number; x: number; y: number; width: number; height: number }) {
  const { palette, isDark } = useTheme();
  const { before, after } = edgesOf(gilt, at, MOST_EDGES);
  const goldLine = isDark ? SEAL_GOLD.frame : SEAL_GOLD.lo;
  const total = x * 2 + width;
  const rects: React.ReactNode[] = [];
  // Furthest first, so the nearer ones lie over them.
  const side = (list: boolean[], dir: 1 | -1) => {
    for (let k = list.length; k >= 1; k--) {
      // The nearest edge (k = 1) is the page next to the one shown.
      const gold = list[k - 1];
      const inset = k * 0.8;
      rects.push(
        <SvgRect
          key={`${dir}-${k}`}
          x={x + dir * k * EDGE + 0.5}
          y={y + inset + 0.5}
          width={width - 1}
          height={height - 2 * inset - 1}
          rx={CORNER}
          fill={palette.fill}
          stroke={gold ? goldLine : palette.outline}
          strokeWidth={gold ? 1.2 : 1}
        />,
      );
    }
  };
  // Right: the pages before it, the nearest first; left: the pages after it.
  side(before.slice().reverse(), 1);
  side(after, -1);
  return (
    <Svg width={total} height={y * 2 + height} style={StyleSheet.absoluteFill} pointerEvents="none" testID="hero-edges">
      {rects}
    </Svg>
  );
}

const styles = StyleSheet.create({
  // The page is the same in every language: left is left inside it.
  page: { borderRadius: CORNER, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', direction: 'ltr' },
  ink: { position: 'absolute', direction: 'ltr' },
  box: { position: 'absolute' },
  clip: { overflow: 'hidden' },
  bar: { position: 'absolute', borderRadius: 2 },
  wash: { borderRadius: 4 },
  pen: { position: 'absolute', left: 0, width: 2, borderRadius: 1 },
  cursor: { position: 'absolute', width: 2.5, borderRadius: 1.25 },
});
