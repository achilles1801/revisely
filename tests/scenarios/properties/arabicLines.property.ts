// Arabic is never lost (BEHAVIOUR.md WORD-3): a text's height as the layout rounds it to pixels (React Native's Yoga,
// PixelGrid.cpp, its arithmetic in single precision) always holds the height its lines measured, wherever it is on the screen.
import fc from 'fast-check';
import { PixelRatio, Platform } from 'react-native';
import { arabicFullV2 } from '../../../src/theme/v2';
import { runs } from './fixtures';

const f = Math.fround;
const near = (a: number, b: number) => Math.abs(a - b) < 0.0001;
/** Yoga's roundValueToPixelGrid, in the double it is given and the float it gives back. */
function round(value: number, px: number, up: boolean, down: boolean): number {
  let scaled = value * px;
  let part = scaled % 1;
  if (part < 0) part += 1;
  if (near(part, 0)) scaled -= part;
  else if (near(part, 1)) scaled = scaled - part + 1;
  else if (up) scaled = scaled - part + 1;
  else if (down) scaled -= part;
  else scaled = scaled - part + (part > 0.5 || near(part, 0.5) ? 1 : 0);
  return f(scaled / px);
}
/** The height left for a text's lines, in its box laid out at `tops` under one another, with a padding under it. */
function content(tops: readonly number[], measured: number, padding: number, px: number): number {
  const height = f(f(measured) + f(padding));
  const top = tops.reduce((y, t) => y + f(t), 0);
  const scaled = height * px;
  const fractional = !near(Math.round(scaled), scaled);
  const box = f(round(top + height, px, fractional, !fractional) - round(top, px, false, true));
  return f(box - f(padding));
}

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.spyOn(PixelRatio, 'get').mockReturnValue(3);
});
afterEach(() => jest.restoreAllMocks());

/** iOS's text sizes, as React Native scales by them. */
const SCALES = [0.823, 0.882, 0.941, 1.118, 1.235, 1.353, 1.786, 2.143, 2.643, 3.143, 3.571];
const place = fc.tuple(fc.integer({ min: 0, max: 6000 }), fc.integer({ min: 0, max: 600 })).map(([a, b]) => [a / 3, b / 3, 24] as const);
const size = fc.integer({ min: 12, max: 30 });
const lines = fc.integer({ min: 1, max: 60 });

function left(scale: number, sizePt: number, n: number, tops: readonly number[], rounded: boolean) {
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(scale);
  const style = arabicFullV2(sizePt);
  const needed = n * (style.lineHeight as number) * scale;
  // iOS measures the lines and rounds up to a pixel (RCTTextLayoutManager).
  const measured = Math.ceil(needed * 3) / 3;
  return { needed, got: content(tops, measured, rounded ? ((style.paddingBottom as number) ?? 0) : 0, 3) };
}

it('[WORD-3] an Arabic text’s box holds all its lines, at any text size, anywhere on an iPhone’s screen', () => {
  fc.assert(
    fc.property(fc.constantFrom(...SCALES), size, lines, place, (scale, sizePt, n, tops) => {
      const { needed, got } = left(scale, sizePt, n, tops, true);
      expect(got + 0.0005).toBeGreaterThanOrEqual(needed);
    }),
    { numRuns: runs(2000) },
  );
});

it('[WORD-3] without the room under it, some would not: 2:201 on Home at the largest text', () => {
  // Five lines of 41 at 3.571: 732.06 points, measured 732.33, and at 512⅓ the box is 732.
  const { needed, got } = left(3.571, 16, 5, [512 + 1 / 3, 0, 24], false);
  expect(needed).toBeCloseTo(732.06, 1);
  expect(got).toBeLessThan(needed);
  expect(left(3.571, 16, 5, [512 + 1 / 3, 0, 24], true).got).toBeGreaterThan(needed);
});
