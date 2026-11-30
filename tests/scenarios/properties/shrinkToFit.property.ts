// A text that shrinks to fit is drawn at its size when it fits (BEHAVIOUR.md TEXT-1): as the layout rounds it on an iPhone of three
// pixels a point (React Native's Yoga, PixelGrid.cpp, in single precision), its box holds its lines wherever it is. iOS shrinks a
// text whose box is shorter than its lines, by however little, to 4 points.
import fc from 'fast-check';
import { PixelRatio, Platform, StyleSheet } from 'react-native';
import { roomToFit } from '../../../src/components/v2/shrinkToFit';
import { runs } from './fixtures';

const f = Math.fround;
const near = (a: number, b: number) => Math.abs(a - b) < 0.0001;
/** Yoga's roundValueToPixelGrid. */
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
/** The height left for a text's lines, in its box laid out at `top`, with a padding under it. */
function content(top: number, lines: number, padding: number, px: number): number {
  const height = f(f(lines) + f(padding));
  const scaled = height * px;
  const fractional = !near(Math.round(scaled), scaled);
  return f(f(round(top + height, px, fractional, !fractional) - round(top, px, false, true)) - f(padding));
}
/** A line height the app uses, at a text size: as iOS measures it, up to a pixel. */
const measured = (line: number, count: number, scale: number) => Math.ceil(line * count * scale * 3 - 1e-6) / 3;
const under = (line: number) => (StyleSheet.flatten(roomToFit({ lineHeight: line })) as { paddingBottom: number }).paddingBottom;

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.spyOn(PixelRatio, 'get').mockReturnValue(3);
});
afterEach(() => jest.restoreAllMocks());

it('[TEXT-1] a text that shrinks to fit has room for its lines anywhere on an iPhone’s screen, at any text size', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 9000 }),
      fc.integer({ min: 12, max: 60 }),
      fc.constantFrom(1, 2),
      fc.constantFrom(0.823, 0.882, 0.941, 1, 1.118, 1.2, 1.235, 1.3, 1.353, 1.4, 1.6),
      (thirds, line, count, scale) => {
        const lines = measured(line, count, scale);
        expect(content(thirds / 3, lines, under(line), 3)).toBeGreaterThanOrEqual(f(lines));
      },
    ),
    { numRuns: runs(2000) },
  );
});

it('[TEXT-1] without it, one in twenty of a screen’s places would not, at the normal size', () => {
  // As seen on a Pro Max: 25 of the 446 such texts on a board were drawn at 4 points, the 25 this arithmetic names.
  const short = [...Array(3 * 512).keys()].filter((thirds) => content(thirds / 3, 25, 0, 3) < f(25));
  expect(short).toHaveLength(117);
});
