// A card's Hijri date is its own day's (THEME-6), with Revisely Dev's test dates too: they are set around today, and the
// week's swipe (ACT-46) showed "23 Ramadan" on 22, 15 and 8 November (the Android pictures, Nov 30 2026).

import { renderHook } from '@testing-library/react-native';
import { useRamadanHijri } from '../useRamadanHijri';

jest.mock('../quiet', () => ({ useRamadanDecor: () => true }));
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => true }));
jest.mock('../../../lib/ramadanDates', () => {
  const real = jest.requireActual('../../../lib/ramadanDates');
  return { ...real, useRamadanDatesVersion: () => 0, ramadanDates: (today: string) => real.testRamadanDates('day23', today) };
});

const TODAY = '2026-11-29';

it.each([
  ['2026-11-29', '23 Ramadan'],
  ['2026-11-22', '16 Ramadan'],
  ['2026-11-15', '9 Ramadan'],
  ['2026-11-07', '1 Ramadan'],
  ['2026-11-06', null],
])('%s is %s when today is the 23rd', (day, hijri) => {
  expect(renderHook(() => useRamadanHijri(day, TODAY)).result.current).toBe(hijri);
});
