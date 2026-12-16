// [RECITE-20] A hidden line shows nothing until it is recited, wherever the page sits on the screen's pixels (Majd, Dec 7
// 2026: "there's been many instances when i'm reciting that i see a bunch of white spots coming up in the line to come --
// clearly a bug that needs to be fixed"). His screenshot: Yusuf's 5th page (239) recited to عَنِّى (12:33), a row of white
// specks along the rest of its line. عَنِّى's notch (its ya's tip past its box, lib/recite/hiddenInk) cut the cover beside
// it into three covers that meet on the baseline, and laid out at `rect × scale` the edge they share came out a pixel
// apart: the layout rounds a view's position from its parent's and its size from the screen's, so with the page between
// two pixels (its height is its width over the print's aspect) a pixel's row stayed open, and the hidden words' strokes
// on the baseline showed through it.
//
// This lays the covers out as the layout does (Yoga's roundLayoutResultsToPixelGrid) and looks at the pixels where two
// covers meet: each one whose surroundings the covers take whole is covered, at every pixel ratio and position.
import React from 'react';
import fc from 'fast-check';
import { PixelRatio, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import type { Rect } from '../../../src/lib/ayahBounds';
import { HiddenInkLayer, hiddenInkPlan } from '../../../src/components/reciteLive/HiddenInkLayer';
import { rectMinus } from '../../../src/lib/recite/hiddenInk';
import { quranWords } from '../../../src/lib/recite/__fixtures__/quranWords';
import { runs } from './fixtures';

const words = quranWords();

/** Yoga's roundValueToPixelGrid: a value in points to the nearest pixel (a half up; within 1e-4 of a pixel is on it), in pixels. */
function toGrid(v: number, ratio: number): number {
  const scaled = v * ratio;
  let f = scaled % 1;
  if (f < 0) f += 1;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
  if (near(f, 0)) return scaled - f;
  if (near(f, 1)) return scaled - f + 1;
  return scaled - f + (f > 0.5 || near(f, 0.5) ? 1 : 0);
}

type Style = { left: number; top: number; width: number; height: number };

/**
 * Where a view lands on the screen, in pixels: laid at `st` in a parent whose corner is at `at` (points, before rounding).
 * Its position is rounded from its parent's and its size from the screen's (roundLayoutResultsToPixelGrid).
 */
function laidOut(st: Style, at: { x: number; y: number }, ratio: number): Rect {
  const x0 = toGrid(at.x, ratio) + toGrid(st.left, ratio);
  const y0 = toGrid(at.y, ratio) + toGrid(st.top, ratio);
  return {
    x0,
    y0,
    x1: x0 + toGrid(at.x + st.left + st.width, ratio) - toGrid(at.x + st.left, ratio),
    y1: y0 + toGrid(at.y + st.top + st.height, ratio) - toGrid(at.y + st.top, ratio),
  };
}

/** Whether the covers take all of `r` (bounds space). */
function takenWhole(r: Rect, covers: Rect[]): boolean {
  let left = [r];
  for (const c of covers) {
    left = left.flatMap((p) => rectMinus(p, c)).filter((p) => p.x1 - p.x0 > 1e-6 && p.y1 - p.y0 > 1e-6);
    if (left.length === 0) return true;
  }
  return false;
}

/**
 * The pixels left open where two covers meet (or all but meet), on a page drawn at `scale` points a unit with its corner at
 * `at` points, at `ratio` pixels a point: each pixel near the edge they share whose surroundings (a pixel and a half every
 * way) the covers take whole, and no cover takes as laid out.
 */
function openWhereCoversMeet(page: number, shown: (w: number) => boolean, scale: number, ratio: number, at: { x: number; y: number }): string[] {
  const ratioNow = jest.spyOn(PixelRatio, 'get').mockReturnValue(ratio);
  const drawn = render(<HiddenInkLayer page={page} scale={scale} words={words} shown={shown} image={null} colors={{ cover: '#000000', guide: '#333333' }} washes={[]} follow={null} />);
  const laid = screen.queryAllByTestId('hidden-cover').map((v) => laidOut(StyleSheet.flatten(v.props.style) as Style, at, ratio));
  drawn.unmount();
  ratioNow.mockRestore();
  const covers: Rect[] = hiddenInkPlan(words, page, shown).lines.flatMap((l) => l.covers);
  const toPx = (b: number, corner: number) => (corner + b * scale) * ratio;
  const toBounds = (px: number, corner: number) => (px / ratio - corner) / scale;
  const taken = (cx: number, cy: number) => laid.some((r) => r.x0 <= cx && cx <= r.x1 && r.y0 <= cy && cy <= r.y1);
  const around = (cx: number, cy: number): Rect => ({ x0: toBounds(cx - 1.5, at.x), x1: toBounds(cx + 1.5, at.x), y0: toBounds(cy - 1.5, at.y), y1: toBounds(cy + 1.5, at.y) });
  const open: string[] = [];
  const unit = 1 / (scale * ratio);
  for (const c of covers) {
    for (const d of covers) {
      if (c === d) continue;
      // c over d, their edge across: the pixels' rows either side of it, along their shared columns.
      if (Math.abs(c.y1 - d.y0) < unit) {
        const y = toPx((c.y1 + d.y0) / 2, at.y);
        const [a, b] = [toPx(Math.max(c.x0, d.x0), at.x), toPx(Math.min(c.x1, d.x1), at.x)];
        for (let cx = Math.floor(a) + 2.5; cx < b - 2; cx += 1) {
          for (const cy of [Math.floor(y) - 0.5, Math.floor(y) + 0.5, Math.floor(y) + 1.5]) {
            if (!taken(cx, cy) && takenWhole(around(cx, cy), covers)) open.push(`page ${page}: the pixel at (${cx}, ${cy}) between ${JSON.stringify(c)} and ${JSON.stringify(d)}`);
          }
        }
      }
      // c beside d (c on the left), their edge down.
      if (Math.abs(c.x1 - d.x0) < unit) {
        const x = toPx((c.x1 + d.x0) / 2, at.x);
        const [a, b] = [toPx(Math.max(c.y0, d.y0), at.y), toPx(Math.min(c.y1, d.y1), at.y)];
        for (let cy = Math.floor(a) + 2.5; cy < b - 2; cy += 1) {
          for (const cx of [Math.floor(x) - 0.5, Math.floor(x) + 0.5, Math.floor(x) + 1.5]) {
            if (!taken(cx, cy) && takenWhole(around(cx, cy), covers)) open.push(`page ${page}: the pixel at (${cx}, ${cy}) between ${JSON.stringify(c)} and ${JSON.stringify(d)}`);
          }
        }
      }
      if (open.length > 5) return open;
    }
  }
  return open;
}

/** Phones' pixel ratios: iPhones (2 and 3) and common Android densities. */
const RATIOS = [2, 3, 2.625, 2.75];

describe('[RECITE-20] a hidden line shows nothing until it is recited, wherever the page sits on the screen’s pixels', () => {
  it('Majd’s screenshot: Yusuf’s 5th page recited to عَنِّى, on his Pro Max, nothing shows along the rest of its line', () => {
    const PAGE = 239;
    const last = words.verseFirstWord(12, 33) + 10;
    expect(words.pageOf(last)).toBe(PAGE);
    const shown = (w: number) => w <= last;
    // His phone's page: 440 points wide (lib/pageFit), at 3 pixels a point; its corner anywhere between two pixels.
    const open: string[] = [];
    for (let k = 0; k < 12; k++) {
      open.push(...openWhereCoversMeet(PAGE, shown, 440 / 1024, 3, { x: 0, y: 100 + k / 12 }));
    }
    expect(open.slice(0, 5)).toEqual([]);
  });

  it('any page, anything shown, any phone: no pixel opens where two covers meet', () => {
    const caseArb = fc.integer({ min: 1, max: 604 }).chain((page) => {
      const [from, to] = words.pageRange(page);
      return fc.record({
        page: fc.constant(page),
        start: fc.integer({ min: from, max: to - 1 }),
        length: fc.integer({ min: 0, max: to - from }),
        extra: fc.uniqueArray(fc.integer({ min: from, max: to - 1 }), { maxLength: 6 }),
        width: fc.integer({ min: 300, max: 440 }),
        ratio: fc.constantFrom(...RATIOS),
        x: fc.double({ min: 0, max: 1, noNaN: true }),
        y: fc.double({ min: 0, max: 200, noNaN: true }),
      });
    });
    fc.assert(
      fc.property(caseArb, ({ page, start, length, extra, width, ratio, x, y }) => {
        const shown = (w: number) => (w >= start && w < start + length) || extra.includes(w);
        const open = openWhereCoversMeet(page, shown, width / 1024, ratio, { x, y });
        expect(open.slice(0, 3)).toEqual([]);
      }),
      { numRuns: runs(120) },
    );
  });
});
