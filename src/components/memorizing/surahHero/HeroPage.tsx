// "Surah as hero" (Revisely Dev, the Memorization page picker): one page of the surah as the mushaf prints it, the ink of every ayah
// in quiet grey and the ayahs memorized in gold, the next one marked, the pages memorized whole stacked either side as gilt edges.
// The page is the reader's own image, drawn twice: tinted grey, and tinted gold inside each memorized ayah's boxes (lib/ayahBounds).
// A box being written sweeps in from its start (the right: the mushaf reads right to left), on the UI thread, from one shared value.
//
// A day's portion is lit by its own layer (PortionLight): a wash behind each of its lines, coming in top down, line after line (Majd,
// Dec 7 2026: "a smooth animation that quickly highlights the verses top down"). The layer is made for one day on one page, starts
// unlit or lit as it is made, and is played only once it is on the screen: nothing it draws depends on a value left over from another
// day, another page or a run that was cut short (a value shared by every page left Friday's light stuck after two ayahs).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Rect as SvgRect } from 'react-native-svg';
import { useTheme } from '../../../context/ThemeContext';
import { useReduceMotion } from '../../../design/motion';
import { pageAspect, type Rect } from '../../../lib/ayahBounds';
import type { AyahKey } from '../../../lib/ayahKeys';
import { edgesOf, LINE_MS, lightingMs, lineStagger, pageAyahs, portionLines, sweepOf } from '../../../lib/memorizing/surahHero';
import { marginMark } from '../../../lib/pageRoom';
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
/** Gold that isn't the portion's, while a portion is lit. */
const QUIET = 0.5;
/** The next ayah's mark: its widest, in points. */
const CURSOR_WIDTH = 2.5;
/** The wash behind a lit portion's lines. */
const WASH = { dark: 0.22, light: 0.17 } as const;
/** Lit for good: past any line's start. */
const ALL_LIT = 1e9;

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

/** A portion's light on one page: played (it resolves true once lit, false if it was cut short), or lit at once. */
export interface LightControls {
  play: () => Promise<boolean>;
  finish: () => void;
}

/** Where a page's lights say they are on the screen and ready, and where they go. */
export interface LightRegistry {
  add: (id: string, controls: LightControls) => void;
  remove: (id: string, controls: LightControls) => void;
}

/** A light's name: the day (or where he ended) and the page. */
export const lightId = (day: string, page: number) => `${day}:${page}`;

/** One line of a portion's light: a wash behind it, coming in from where the line starts, after the lines above it. */
function LineWash({ r, i, zoom, t, stagger, color, opacity }: { r: Rect; i: number; zoom: number; t: SharedValue<number>; stagger: number; color: string; opacity: number }) {
  const w = (r.x1 - r.x0) * zoom;
  const style = useAnimatedStyle(() => {
    const f = clamp01((t.value - i * stagger) / LINE_MS);
    const e = 1 - (1 - f) * (1 - f) * (1 - f);
    // In from where the line starts (the right: the mushaf reads right to left), fading as it comes.
    return { opacity: opacity * e, transform: [{ translateX: ((1 - e) * w) / 2 }, { scaleX: 0.0001 + e * 0.9999 }] };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.wash, { left: r.x0 * zoom - 2, top: r.y0 * zoom, width: w + 4, height: (r.y1 - r.y0) * zoom, backgroundColor: color }, style]}
    />
  );
}

/**
 * A day's portion on one page, lit line by line, top down. It is made unlit (to be played) or lit, and tells the registry once it is
 * on the screen, a frame after it is made, so it is never played before its views are there.
 */
function PortionLight({
  id,
  page,
  ayahs,
  zoom,
  lit,
  registry,
}: {
  id: string;
  page: number;
  ayahs: readonly AyahKey[];
  zoom: number;
  lit: boolean;
  registry: LightRegistry;
}) {
  const { isDark } = useTheme();
  const lines = useMemo(() => portionLines(page, ayahs), [page, ayahs]);
  const stagger = lineStagger(lines.length);
  const total = lightingMs(lines.length);
  const t = useSharedValue(lit ? ALL_LIT : 0);
  // The light's own value, made with it and kept for its life (registered once, so a run never meets a second copy of it).
  const value = useRef(t).current;
  const [done, setDone] = useState(lit);
  useEffect(() => {
    const controls: LightControls = {
      play: () =>
        new Promise<boolean>((resolve) => {
          setDone(false);
          value.value = 0;
          value.value = withTiming(total, { duration: total, easing: Easing.linear }, (finished) => {
            if (finished) value.value = ALL_LIT;
            runOnJS(resolve)(finished === true);
          });
        }).then((ok) => {
          if (ok) setDone(true);
          return ok;
        }),
      finish: () => {
        cancelAnimation(value);
        value.value = ALL_LIT;
        setDone(true);
      },
    };
    // On the screen a frame after it is made: its views, and the styles that move them, are there by then.
    const frame = requestAnimationFrame(() => registry.add(id, controls));
    return () => {
      cancelAnimationFrame(frame);
      registry.remove(id, controls);
    };
  }, [id, registry, value, total]);
  const color = isDark ? SEAL_GOLD.mid : SEAL_GOLD.lo;
  const first = ayahs[0];
  const last = ayahs[ayahs.length - 1];
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID={`hero-${done ? 'lit' : 'lighting'}-${first}-${last}`}>
      {lines.map((r, i) => (
        <LineWash key={`${r.y0}`} r={r} i={i} zoom={zoom} t={value} stagger={stagger} color={color} opacity={isDark ? WASH.dark : WASH.light} />
      ))}
    </View>
  );
}

/** One box of an ayah in gold: its part of the page tinted gold, written in from its start as `gild` passes it when it is new. */
function GoldBox({
  r,
  zoom,
  inkW,
  inkH,
  uri,
  tint,
  opacity,
  gild,
  start,
  len,
  writing,
  testID,
}: {
  r: Rect;
  zoom: number;
  inkW: number;
  inkH: number;
  uri: string | null;
  tint: string;
  opacity: number;
  gild: SharedValue<number>;
  start: number;
  len: number;
  /** Being written now: drawn as far as `gild` has come; otherwise whole. */
  writing: boolean;
  testID?: string;
}) {
  const w = (r.x1 - r.x0) * zoom;
  const h = (r.y1 - r.y0) * zoom;
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: writing ? (1 - clamp01((gild.value - start) / len)) * w : 0 }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ translateX: writing ? -(1 - clamp01((gild.value - start) / len)) * w : 0 }] }));
  const pen = useAnimatedStyle(() => {
    const f = writing ? clamp01((gild.value - start) / len) : 1;
    return { opacity: f > 0 && f < 1 ? 1 : 0, transform: [{ translateX: (1 - f) * w - 1 }] };
  });
  return (
    <View style={[styles.box, { left: r.x0 * zoom, top: r.y0 * zoom, width: w, height: h, opacity }]} pointerEvents="none" testID={testID}>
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
      {writing ? <Animated.View style={[styles.pen, { height: h * 0.7, top: h * 0.15, backgroundColor: SEAL_GOLD.hi }, pen]} /> : null}
    </View>
  );
}

/**
 * The next ayah: a thin bar in the accent in the margin beside the line it starts on, breathing. Until Dec 7 2026 it stood just inside
 * the ayah's start, over its first letter; nothing drawn on a page covers a word (READ-6, lib/pageRoom), as "You stopped here".
 */
function Cursor({ page, r, zoom, color }: { page: number; r: Rect; zoom: number; color: string }) {
  const reduce = useReduceMotion();
  const breathe = useSharedValue(1);
  useEffect(() => {
    if (reduce) return undefined;
    breathe.value = withRepeat(withSequence(withTiming(0.35, { duration: 900 }), withTiming(1, { duration: 900 })), -1);
    return () => cancelAnimation(breathe);
  }, [reduce, breathe]);
  const style = useAnimatedStyle(() => ({ opacity: breathe.value }));
  const at = marginMark(page, r, zoom, { width: CURSOR_WIDTH, ofLine: 0.8 });
  if (!at) return null;
  const width = (at.x1 - at.x0) * zoom;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.cursor, { left: at.x0 * zoom, top: at.y0 * zoom, width, height: (at.y1 - at.y0) * zoom, borderRadius: width / 2, backgroundColor: color }, style]}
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
  /** The portion shown (a day picked, or with none picked the latest): its gold whole, the rest quieter, and its light. */
  glow: { day: string; ayahs: ReadonlySet<AyahKey>; lit: boolean } | null;
  registry: LightRegistry;
  /** The next ayah to memorize, marked where it starts. */
  cursor: AyahKey | null;
}

/** The page card: the print's ink, grey and gold, and the portion's light. */
export function HeroPage({ page, surah, width, height, gold, fresh, gild, glow, registry, cursor }: HeroPageProps) {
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
  const glowing = glow?.ayahs;
  // The portion's ayahs on this page, in order: its light.
  const lightAyahs = useMemo(() => (glowing ? ayahs.filter((a) => glowing.has(a.key) && gold.has(a.key)).map((a) => a.key) : []), [glowing, ayahs, gold]);
  const next = cursor != null ? ayahs.find((a) => a.key === cursor && a.rects.length > 0) : undefined;
  // Another surah's ayah of the portion, on a page two share: in gold with it, not set back.
  const golden = (a: (typeof ayahs)[number]) => a.state === 'gold' || (a.state === 'other' && glowing?.has(a.key) === true && gold.has(a.key));
  return (
    <View style={[styles.page, { width, height, backgroundColor: palette.fill, borderColor: palette.outline }]} testID="hero-page">
      <View style={[styles.ink, { left: INK_PAD, top: INK_PAD, width: inkW, height: inkH }]}>
        {glow && lightAyahs.length > 0 ? (
          <PortionLight key={lightId(glow.day, page)} id={lightId(glow.day, page)} page={page} ayahs={lightAyahs} zoom={zoom} lit={glow.lit} registry={registry} />
        ) : null}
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
          ayahs.flatMap((a) =>
            a.rects.map((r, i) => (
              <View
                key={`g${a.key}-${i}`}
                style={[styles.bar, { left: r.x0 * zoom + 1, top: r.y0 * zoom + (r.y1 - r.y0) * zoom * 0.36, width: Math.max(1, (r.x1 - r.x0) * zoom - 2), height: (r.y1 - r.y0) * zoom * 0.28, backgroundColor: greyInk, opacity: 0.5 }]}
              />
            )),
          )
        )}
        {/* Another surah sharing the page, set back. */}
        {ayahs
          .filter((a) => a.state === 'other' && !golden(a))
          .flatMap((a) =>
            a.rects.map((r, i) => (
              <View key={`o${a.key}-${i}`} style={[styles.box, { left: r.x0 * zoom, top: r.y0 * zoom, width: (r.x1 - r.x0) * zoom, height: (r.y1 - r.y0) * zoom, backgroundColor: palette.fill, opacity: 0.6 }]} />
            )),
          )}
        {ayahs.flatMap((a) => {
          const writing = freshSet.has(a.key);
          if (!golden(a) && !writing) return [];
          return a.rects.map((r, i) => (
            <GoldBox
              key={`${a.key}-${i}`}
              r={r}
              zoom={zoom}
              inkW={inkW}
              inkH={inkH}
              uri={image}
              tint={goldInk}
              opacity={glowing && !glowing.has(a.key) && !writing ? QUIET : 1}
              gild={gild}
              start={sweep.get(r) ?? 0}
              len={Math.max(1, r.x1 - r.x0)}
              writing={writing}
              testID={i === 0 ? `hero-gold-${a.key}` : undefined}
            />
          ));
        })}
        {next && fresh.length === 0 ? <Cursor page={page} r={next.rects[0]} zoom={zoom} color={palette.primary} /> : null}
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
  wash: { position: 'absolute', borderRadius: 5 },
  pen: { position: 'absolute', left: 0, width: 2, borderRadius: 1 },
  cursor: { position: 'absolute' },
});
