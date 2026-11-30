// How large this phone draws a text size, where that isn't simply the size times its text scale.
//
// From Android 14 a larger text size makes small text grow more than large text, so a page stays readable. React Native
// scales a text's lineHeight the same way, but apart from its fontSize (0.81, TextAttributeProps.java: the size capped by
// maxFontSizeMultiplier, the line not), and a line is always larger than its letters: it grows less, and the line that holds
// Amiri's harakat at the normal size no longer does. A 20 pt ayah is drawn at 34 with the text size at its largest, its 51 pt
// line at 57, where 34 pt letters need 86; a Text draws only inside its own box, so the tops of the harakat were cut on an
// ayah's first line (found Nov 30 2026; from one notch above the normal size).
//
// Nothing here knows Android's numbers: they differ by version and maker. The phone is asked (components/TextScaleProbe,
// under the splash) how tall it draws lines of some sizes, which it scales exactly as it does a font's size. iOS, Android
// until 13 and the normal text size scale by one number, and nothing changes there.

import { useSyncExternalStore } from 'react';
import { Dimensions, PixelRatio, Platform } from 'react-native';

/** The sizes the phone is asked about: the app's own, and enough above them for their lines. */
export const PROBE_SIZES: readonly number[] = [
  8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 26, 28, 30, 34, 38, 42, 46, 51, 54, 61, 66, 71, 80, 90, 100, 120, 160, 220,
];

interface Measured {
  fontScale: number;
  /** [size as written, points drawn], smallest first. */
  samples: readonly (readonly [number, number])[];
}

let measured: Measured | null = null;
/** The text size the phone was last asked at, and how many times it has been. */
let answered: number | null = null;
let answers = 0;
const listeners = new Set<() => void>();

/** Android with a text size other than the normal one: only there is the phone asked. */
export const asksThePhone = (): boolean => Platform.OS === 'android' && Math.abs(PixelRatio.getFontScale() - 1) > 0.001;

/**
 * What the phone drew for PROBE_SIZES (null: it couldn't be asked). A phone that scales every size by its text scale, to the
 * pixel, is as one that wasn't asked.
 */
export function setMeasuredTextScale(samples: readonly (readonly [number, number])[] | null, fontScale = PixelRatio.getFontScale(), density = PixelRatio.get()): void {
  const linear = samples?.every(([sp, dp]) => Math.abs(dp - sp * fontScale) <= 1 / density + 0.001) ?? true;
  measured = samples && samples.length > 1 && !linear ? { fontScale, samples: [...samples].sort((a, b) => a[0] - b[0]) } : null;
  answered = samples ? fontScale : answered;
  answers += 1;
  listeners.forEach((l) => l());
}

const now = (fontScale: number): Measured | null => (measured && Platform.OS === 'android' && Math.abs(measured.fontScale - fontScale) < 0.001 ? measured : null);

/** From one column of the samples to the other, straight between two of them, and past the last as from the last. */
function between(samples: Measured['samples'], from: 0 | 1, value: number): number {
  const to = from === 0 ? 1 : 0;
  const [first] = samples;
  if (value <= first[from]) return (value * first[to]) / first[from];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (value <= b[from]) return a[to] + ((value - a[from]) * (b[to] - a[to])) / (b[from] - a[from]);
  }
  const last = samples[samples.length - 1];
  return (value * last[to]) / last[from];
}

/** How large a size is drawn, in points, at a text scale. */
export function drawnSize(size: number, fontScale: number): number {
  const m = now(fontScale);
  return m ? between(m.samples, 0, size) : size * fontScale;
}

/**
 * The lineHeight for text of a size that needs a line of `ratio` times it, whatever the text size: at the normal size, on
 * iOS and where sizes scale by one number, `size * ratio` rounded up, as it always was; where the line would come out too
 * short against its letters, what comes out right. `max`: the Text's own maxFontSizeMultiplier (its letters stop growing there
 * and its line doesn't), 1 for a Text that doesn't scale.
 */
export function lineHeightFor(size: number, ratio: number, max: number | null | undefined = null): number {
  const line = Math.ceil(size * ratio);
  if (Platform.OS !== 'android') return line;
  const m = now(PixelRatio.getFontScale());
  if (!m) return line;
  // Letters are drawn in whole pixels, rounded up.
  const density = PixelRatio.get();
  const letters = Math.min(between(m.samples, 0, size), max ? Math.ceil(size * max * density) / density : Infinity);
  const need = letters * ratio;
  return between(m.samples, 0, line) >= need ? line : Math.ceil(between(m.samples, 1, need));
}

/**
 * iOS at three pixels a point, at a text size other than the normal one, where a text's height is seldom a whole number of
 * points: a height in thirds isn't exact in the layout's arithmetic, and past 512 points it can come out a pixel short
 * (Yoga's PixelGrid.cpp floors a text's end when its height is a whole number of pixels, and 1462.9998 isn't 1463). The last
 * line then doesn't fit by that pixel, and iOS draws what it held over the line before: on Home at the largest text 2:201
 * had no "al-akhirati hasanah" (found Nov 30 2026).
 */
export const losesAPixel = (): boolean => Platform.OS === 'ios' && PixelRatio.get() >= 3 && Math.abs(PixelRatio.getFontScale() - 1) > 0.001;

const onTextSize = (changed: () => void): (() => void) => {
  const sub = Dimensions.addEventListener('change', changed);
  listeners.add(changed);
  return () => {
    sub.remove();
    listeners.delete(changed);
  };
};

/**
 * The phone's text size and what it answered about it, kept up with while the app runs. ThemeProvider asks for it, so that
 * everything drawn with the theme is drawn again when either changes: a phone lays text out at its new size by itself, with the
 * styles of the old one.
 */
export const useTextScale = (): string => useSyncExternalStore(onTextSize, () => `${PixelRatio.getFontScale()} ${answers}`);

/** Whether there is nothing to ask the phone, or it has answered at the text size it has now (App asks it when not). */
export const textScaleKnown = (): boolean => !asksThePhone() || answered === PixelRatio.getFontScale();
export const useTextScaleKnown = (): boolean => useSyncExternalStore(onTextSize, textScaleKnown);
