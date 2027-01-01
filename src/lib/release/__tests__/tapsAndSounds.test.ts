// Which of Recite's sounds and the light taps everyone has (RECITE-15, RECITE-53, TAB-10), and that each has a switch of
// its own. A piece turned off for the store app changes its line in EVERYONE here, and nothing else in this file.
let mockDev = false;
jest.mock('../../variant', () => ({ ...jest.requireActual('../../variant'), isDevVariant: () => mockDev }));

import { TAPS_RELEASED, tapsOn, type TapsPiece } from '../tapsAndSounds';

/** What the store app has. */
const EVERYONE: Record<TapsPiece, boolean> = { takeCues: true, loudMistake: true, taps: true, soundKeptOut: true };
const PIECES = Object.keys(TAPS_RELEASED) as TapsPiece[];
const has = () => Object.fromEntries(PIECES.map((p) => [p, tapsOn(p)]));

afterEach(() => {
  jest.restoreAllMocks();
  mockDev = false;
});

it('the store app has them, with nothing set', () => {
  expect(has()).toEqual(EVERYONE);
});

it.each(PIECES)('%s turned off alone: the store app loses it and keeps the rest; Revisely Dev keeps them all', (piece) => {
  jest.replaceProperty(TAPS_RELEASED as Record<TapsPiece, boolean>, piece, false);
  expect(has()).toEqual({ ...EVERYONE, [piece]: false });
  mockDev = true;
  expect(has()).toEqual(Object.fromEntries(PIECES.map((p) => [p, true])));
});
