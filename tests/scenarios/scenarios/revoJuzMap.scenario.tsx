// Coverage's fill where 1.0.5 still draws it (ACT-26, ACT-25): Revo's juz map. The one Activity tab's Coverage is the shelf
// (ACT-60), so the two tabs' Juz | Surah | Page views are gone; Revo's map of the thirty juz fills each as their tiles did, from
// the left by the share revised this week (dark) then this month (light), with the outline saying what the rest is: grey for not
// revised yet, red for 30+ days. The real chart, its tiles' fills read as they are drawn.
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { JuzMapChart } from '../../../src/components/revo/charts/JuzMapChart';
import { CoverageFill } from '../../../src/components/activity/CoverageFill';
import type { RevisionLog, UserPage } from '../../../src/types';
import { paletteV2 } from '../../../src/theme/v2';

const palette = paletteV2(false, 'indigo');
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteV2: p } = jest.requireActual('../../../src/theme/v2');
  const pal = p(false, 'indigo');
  return { useTheme: () => ({ palette: pal, theme: pal, isDark: false }) };
});

const TODAY = '2026-11-08';
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Juz 29 memorized on 1 September, Juz 30 on 1 November; nothing else. */
function pages(): UserPage[] {
  const memorizedOn = (p: number) => (p >= 582 ? '2026-11-01' : p >= 562 ? '2026-09-01' : null);
  return range(1, 604).map(
    (p) =>
      ({
        pageNumber: p,
        status: memorizedOn(p) ? 'memorized' : 'not_started',
        dateMemorized: memorizedOn(p),
        lastRevisedDate: null,
        weaknessRating: 3,
        skipCount: 0,
      }) as unknown as UserPage,
  );
}

const log = (date: string, revised: number[]): RevisionLog =>
  ({ date, assignedPages: revised, pagesRevised: revised, pagesSkipped: [], weaknessUpdates: [], durationMinutes: 10 }) as unknown as RevisionLog;

/** A tile's fill, as it is drawn. */
const fill = (juz: number) => screen.getByTestId(`revo-chart-juz-${juz}`).findByType(CoverageFill).props.look as {
  segments: { share: number; backgroundColor: string }[];
  outline: string | null;
  ground: { backgroundColor?: string };
};

it('[ACT-26] [ACT-25] Revo’s juz map fills each juz as Coverage’s tiles did: this week dark, this month light, the rest outlined grey (not revised yet) or red (30+ days)', () => {
  render(
    <JuzMapChart
      title="Your juz"
      today={TODAY}
      // Today Juz 30's first five pages; two weeks ago Juz 29's first ten. The rest of Juz 29 hasn't been revised since it was
      // memorized in September; the rest of Juz 30 was memorized a week ago.
      logs={[log(TODAY, range(582, 586)), log('2026-10-25', range(562, 571))]}
      userPages={pages()}
      firstDay="2026-09-01"
    />,
  );
  // Juz 30: 5 of 23 revised this week, the other 18 not revised yet (memorized a week ago): grey, never red.
  expect(fill(30).segments).toEqual([{ share: 5 / 23, backgroundColor: palette.heat[3], color: palette.heatInk[3] }]);
  expect(fill(30).outline).toBe(palette.secondary);
  // Juz 29: 10 of 20 revised this month, the other 10 over 30 days: red.
  expect(fill(29).segments).toEqual([{ share: 10 / 20, backgroundColor: palette.heat[1], color: palette.heatInk[1] }]);
  expect(fill(29).outline).toBe(palette.red);
  // Juz 1, not memorized: the quiet tile, no fill and no outline.
  expect(fill(1)).toMatchObject({ segments: [], outline: null, ground: { backgroundColor: palette.heat[0] } });
});
