// The sun as drawn (ACT-47, ACT-54): a path of rays a juz and no more, whichever way it is cut; the middle with and without its number;
// every kind of account; lines for a small one; mirrored in Arabic, the number not. Where everything is: sunView.property,
// sunCut.property. What a finger does: useSunMover.test, SunTurning.test.
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

jest.mock('react-native-reanimated', () => ({ ...require('react-native-reanimated/mock'), useAnimatedProps: (fn: () => unknown) => fn() }));
require('react-native-gesture-handler/jestSetup');
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'crimson'), isDark: true }) };
});

import { Gesture } from 'react-native-gesture-handler';
import { QuranSun } from '../QuranSun';
import type { SunMover } from '../useSunMover';
import { sunDrawing } from '../../../lib/sunDrawing';
import type { SunCut } from '../../../lib/sunCut';
import { sunPages, sunRadii, roundDays, type SunFrame, type SunPage } from '../../../lib/sunView';
import { GLOW_EDGES } from '../../../lib/sunDrawing';
import { dialFits, dialLabels } from '../../../lib/sunLabels';
import { sunRounds, type SunRounds } from '../../../lib/sunWords';
import { shiftDay } from '../../../lib/dayKeys';

const TODAY = '2026-11-30';
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
const CYCLE = 23;
/** Pages and how long each has waited; null: never revised, memorized `since` days ago. */
function pagesOf(memorized: number[], wait: (p: number) => number | null, since = 3): SunPage[] {
  return sunPages({
    memorized,
    last: (p) => (wait(p) == null ? null : shiftDay(TODAY, -wait(p)!)),
    since: () => shiftDay(TODAY, -since),
    today: TODAY,
    cycleDays: CYCLE,
  });
}
const usual = pagesOf(range(1, 604), (p) => Math.floor((604 - p) / 30));
const SIZE = 402;
const FRAME: SunFrame = { size: SIZE, ...sunRadii(SIZE), mirrored: false };
const mover = (lit: number, turned: number) =>
  ({
    lit: { value: lit },
    turned: { value: turned },
    moving: { value: 0 },
    onSun: Gesture.Exclusive(Gesture.Tap(), Gesture.LongPress()),
  }) as unknown as SunMover;
function draw(
  pages: SunPage[],
  {
    cut = 'page',
    mirrored = false,
    rounds = sunRounds(3.5),
    lit = 0,
    mark = true,
    turned = 0,
  }: { cut?: SunCut; mirrored?: boolean; rounds?: SunRounds | null; lit?: number; mark?: boolean; turned?: number } = {},
) {
  const frame: SunFrame = { ...FRAME, mirrored };
  const days = roundDays(pages, CYCLE);
  return render(
    <QuranSun
      drawing={sunDrawing(pages, days, frame, cut)}
      pages={pages}
      days={days}
      frame={frame}
      fontScale={1}
      rounds={rounds}
      mover={mover(lit, turned)}
      mark={mark}
      still={false}
      fades
      opening={null}
      label="Your Qur’an, 3.5 times round"
      hint="Swipe"
      value="Yusuf, 37 days, late, 12 of 114"
      actions={[{ name: 'increment' }]}
      onAction={() => undefined}
    />,
  );
}
const ids = (id: RegExp) => screen.queryAllByTestId(id, { includeHiddenElements: true });
const one = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });

describe('what is drawn', () => {
  it('a path a juz, the number and its words, one adjustable', () => {
    draw(usual);
    expect(ids(/^quran-sun-juz-/)).toHaveLength(30);
    expect(one('quran-sun-number')!.props.children).toBe('3.5');
    expect(one('quran-sun-unit')!.props.children).toBe('times round');
    expect(one('quran-sun-round')).not.toBeNull();
    expect(one('quran-sun-ghosts')).toBeNull();
    const sun = screen.getByTestId('quran-sun').props;
    expect([sun.accessibilityRole, sun.accessibilityLabel, sun.accessibilityValue]).toEqual([
      'adjustable',
      'Your Qur’an, 3.5 times round',
      { text: 'Yusuf, 37 days, late, 12 of 114' },
    ]);
  });

  it.each(['juz', 'surah', 'page'] as const)('%s: as many paths, whichever way it is cut', (cut) => {
    draw(usual, { cut });
    expect(ids(/^quran-sun-juz-/)).toHaveLength(30);
  });

  it('until the items are in there is no number and no arc, and every ray is there', () => {
    draw(usual, { rounds: null });
    expect(one('quran-sun-number')).toBeNull();
    expect(one('quran-sun-round')).toBeNull();
    expect(ids(/^quran-sun-juz-/)).toHaveLength(30);
  });

  it('a whole number of rounds has no arc: it would be a speck', () => {
    draw(usual, { rounds: sunRounds(3) });
    expect(one('quran-sun-round')).toBeNull();
    expect(one('quran-sun-number')!.props.children).toBe('3');
  });

  it('a small account is lines with round ends; a large one is not', () => {
    draw(pagesOf(range(562, 604), () => 1));
    // react-native-svg's native value for a round cap.
    expect(ids(/^quran-sun-juz-/)[0].props.strokeLinecap).toBe(1);
    screen.unmount();
    draw(usual);
    expect(ids(/^quran-sun-juz-/)[0].props.strokeLinecap).not.toBe(1);
    screen.unmount();
    // Cut by surah they aren't all of one width, so they are shapes.
    draw(
      pagesOf(range(562, 604), () => 1),
      { cut: 'surah' },
    );
    expect(ids(/^quran-sun-juz-/)[0].props.strokeLinecap).not.toBe(1);
    expect(ids(/^quran-sun-juz-/)[0].props.d).toMatch(/A/);
  });

  it('the light round the rays is laid in solid colours, the widest first, and only its fill is let through', () => {
    draw(usual, { cut: 'juz' });
    const glow = ids(/^quran-sun-glow-\d+$/).map((n) => n.props as { strokeWidth: number; stroke: unknown; strokeOpacity?: number; opacity?: number });
    expect(glow.length).toBe(GLOW_EDGES.length);
    expect(glow.map((g) => Number(g.strokeWidth))).toEqual(GLOW_EDGES.map((e) => e.width));
    expect(new Set(glow.map((g) => JSON.stringify(g.stroke))).size).toBe(GLOW_EDGES.length);
    for (const g of glow) expect([g.strokeOpacity ?? 1, g.opacity ?? 1]).toEqual([1, 1]);
  });

  it('what is lit: its length in ink, more for a late one, and its own rays on it', () => {
    const late = pagesOf(range(1, 604), (p) => (p <= 21 ? 40 : 3));
    type Node = ReturnType<typeof screen.getByTestId>;
    const path = (id: string) =>
      screen.UNSAFE_root.findAll((n: Node) => n.props.testID === id && n.props.animatedProps)[0].props.animatedProps as {
        d: string;
        fillOpacity: number;
      };
    const ink = () => path('quran-sun-lit-behind');
    draw(late, { cut: 'juz', lit: 2 });
    const opacity = ink().fillOpacity;
    expect(ink().d).toMatch(/^M.*Z$/);
    expect(path('quran-sun-lit-rays').d).toMatch(/^M\d/);
    screen.unmount();
    draw(late, { cut: 'juz', lit: 1 });
    expect(ink().fillOpacity).toBeGreaterThan(opacity);
    expect(path('quran-sun-lit-rays').d).toBe('M0 0');
    screen.unmount();
    draw(late, { cut: 'juz' });
    expect(ink().d).toBe('M0 0');
  });

  it('a mark at 6 o’clock, and none where nothing turns', () => {
    draw(usual);
    expect(one('sun-mark')).not.toBeNull();
    screen.unmount();
    draw(usual, { mark: false });
    expect(one('sun-mark')).toBeNull();
  });

  it('over half late: no ray, where they were', () => {
    draw(pagesOf(range(1, 604), () => 36));
    expect(ids(/^quran-sun-juz-/)).toHaveLength(0);
    expect(one('quran-sun-ghosts')).not.toBeNull();
  });

  it('not revised yet: dots; a few of them, nothing', () => {
    draw(pagesOf(range(1, 100), (p) => (p <= 20 ? 1 : null)));
    expect(one('quran-sun-fresh')).not.toBeNull();
    screen.unmount();
    draw(pagesOf(range(1, 604), (p) => (p <= 590 ? 1 : null)));
    expect(one('quran-sun-fresh')).toBeNull();
  });

  it.each([0, 1, 2, 23, 60, 61, 604])('%s pages memorized: nothing breaks, and no path has a number that isn’t one', (n) => {
    draw(pagesOf(range(1, n), (p) => p % 20));
    const d = ids(/^quran-sun-(juz|round|ghosts|fresh)/).map((x) => x.props.d as string);
    for (const path of d) expect(path).not.toMatch(/NaN|Infinity|undefined/);
    expect(ids(/^quran-sun-juz-/).length).toBe(
      n === 0 ? 0 : new Set(range(1, n).map((p) => (p === 1 ? 1 : Math.min(30, Math.floor((p - 2) / 20) + 1)))).size,
    );
  });

  it('in Arabic it is mirrored and the number is not', () => {
    draw(usual);
    const left = ids(/^quran-sun-juz-10$/)[0].props.d as string;
    screen.unmount();
    draw(usual, { mirrored: true });
    const right = ids(/^quran-sun-juz-10$/)[0].props.d as string;
    const x = (d: string) => Number(d.match(/^M(-?[\d.]+)/)![1]);
    expect(x(right)).toBeCloseTo(SIZE - x(left), 1);
    expect(one('quran-sun-number')!.props.style).not.toHaveProperty('transform');
  });
});

describe('[ACT-57] its few words', () => {
  const all = (prefix: RegExp) => ids(prefix).map((n) => n.props.children as string);
  /** A text's own and its parents' opacity, as drawn. */
  const seen = (id: string) => {
    let n: ReturnType<typeof screen.getByTestId> | null = one(id);
    let opacity = 1;
    while (n) {
      const style = StyleSheet.flatten(n.props.style as never) as { opacity?: number } | undefined;
      opacity = Math.min(opacity, style?.opacity ?? 1);
      n = n.parent;
    }
    return opacity;
  };
  const late = pagesOf(range(1, 604), (p) => (p > 235 && p < 248 ? 40 : Math.floor((604 - p) / 30)));

  it('the dial and, at rest, the words on the light; VoiceOver stops on none of them', () => {
    draw(late, { cut: 'juz' });
    expect(all(/^sun-dial-/)[0]).toBe('Juz 1');
    expect(all(/^sun-dial-/).length).toBeGreaterThan(2);
    expect(all(/^sun-word-/).sort()).toEqual(expect.arrayContaining(['Late', 'Today']));
    expect(seen('sun-word-today')).toBe(1);
    expect(screen.queryByTestId('sun-word-today')).toBeNull();
    expect(screen.queryByTestId('sun-dial-juz-1')).toBeNull();
    // Their size follows the text a little, never the system's scaling.
    expect(one('sun-word-today')!.props.allowFontScaling).toBe(false);
  });

  it('with something lit the words are gone and the dial stays, but not beside what is lit', () => {
    draw(late, { cut: 'juz', lit: 12 });
    expect(seen('sun-word-today')).toBe(0);
    expect(seen('sun-dial-juz-1')).toBe(1);
    screen.unmount();
    draw(late, { cut: 'juz', lit: 1 });
    expect(seen('sun-dial-juz-1')).toBe(0);
  });

  // In a view that is none tall, a view with no height of its own is none tall too, and its text hangs below: the numbers stood 8 pt
  // under their places on every phone (Dec 1 2026), and no layout runs here.
  it.each(['sun-dial-juz-1', 'sun-word-today'])('%s is centred on its place: every view between is as tall as its text', (id) => {
    draw(late, { cut: 'juz' });
    const styleOf = (n: { props: { style?: unknown } }) =>
      (StyleSheet.flatten(n.props.style as never) ?? {}) as { height?: number; transform?: unknown; justifyContent?: string; lineHeight?: number };
    const text = styleOf(one(id)!);
    expect(text.height).toBe(text.lineHeight);
    let n = one(id)!.parent!;
    const between: (number | 'none')[] = [];
    for (; !styleOf(n).transform; n = n.parent!) if (typeof n.type === 'string') between.push(styleOf(n).height ?? 'none');
    expect(between.filter((h) => h !== text.height)).toEqual([]);
    expect([styleOf(n).height, styleOf(n).justifyContent]).toEqual([0, 'center']);
  });

  it('a number that would leave the box isn’t there', () => {
    // Half a juz, whole rays: "Juz 30" at 3 o'clock is wider than what is left beside the sun.
    const few = pagesOf(range(583, 602), () => 0);
    const turned = (by: number) => {
      draw(few, { cut: 'page', turned: by });
      const at = seen('sun-dial-juz-30');
      screen.unmount();
      return at;
    };
    const [label] = dialLabels(sunDrawing(few, roundDays(few, CYCLE), FRAME, 'page').layout, few, roundDays(few, CYCLE), FRAME, 1);
    expect(turned(0)).toBe(1);
    expect(dialFits(label, SIZE, 0.25 - label.turn)).toBe(false);
    expect(turned(0.25 - label.turn)).toBe(0);
  });

  it('a number near the mark isn’t there, unless there is no mark', () => {
    const near = () =>
      ids(/^sun-dial-/)
        .map((n) => n.props.testID as string)
        .filter((id) => seen(id) === 0);
    // Juz 15 of 30 is at 6 o'clock.
    draw(
      pagesOf(range(1, 604), () => 1),
      { cut: 'juz' },
    );
    expect(near()).toEqual(['sun-dial-juz-15']);
    screen.unmount();
    draw(
      pagesOf(range(1, 604), () => 1),
      { cut: 'juz', mark: false },
    );
    expect(near()).toEqual([]);
  });
});
