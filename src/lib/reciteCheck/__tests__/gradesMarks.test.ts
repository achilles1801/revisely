// RECITE-39: grading the checker is Revisely Dev's, behind its Testing switch, on unless turned off; the store app never
// offers it, whatever a phone kept.

let mockDev = true;
jest.mock('../../variant', () => ({ ...jest.requireActual('../../variant'), isDevVariant: () => mockDev }));

import { gradesMarks, parseReciteCheckSettings, RECITE_CHECK_DEFAULTS } from '../settings';

afterEach(() => {
  mockDev = true;
});

it('[RECITE-39] Revisely Dev grades by default and stops when the switch is off; the store app never does', () => {
  expect(RECITE_CHECK_DEFAULTS.truthMarks).toBe(true);
  expect(gradesMarks(RECITE_CHECK_DEFAULTS)).toBe(true);
  expect(gradesMarks(parseReciteCheckSettings(JSON.stringify({ truthMarks: false })))).toBe(false);
  // A damaged value is the default.
  expect(parseReciteCheckSettings(JSON.stringify({ truthMarks: 'yes' })).truthMarks).toBe(true);
  mockDev = false;
  expect(gradesMarks(RECITE_CHECK_DEFAULTS)).toBe(false);
});
