import { pace } from '../../activityInsights';
import { timedRevisions } from '../../insightsTaps';
import { weeklyPace } from '../../insightsRange';
import { paceView } from '../../insightsView';
import { timedPageCount } from '../timed';

const TODAY = '2026-11-25';
const day = (k: number) => new Date(Date.UTC(2026, 10, 25 - k)).toISOString().slice(0, 10);
const PAGES = Array.from({ length: 20 }, (_, k) => k + 1);
/** Twelve days of twenty pages, ten minutes of them timed over five pages. */
const revised = Array.from({ length: 12 }, (_, k) => ({ day: day(k), countsFor: day(k), pages: PAGES, minutes: 10, timedPages: [1, 2, 3, 4, 5] }));
const untold = revised.map(({ timedPages: _, ...r }) => r);

it('[SESS-10] the pages a day’s minutes went into, where that is known; else all of them', () => {
  expect([timedPageCount(revised[0]), timedPageCount(untold[0]), timedPageCount({ pages: PAGES, timedPages: [] })]).toEqual([5, 20, 20]);
});

it('[SESS-10] Pace, wherever it is worked out: five pages timed of a day’s twenty are two minutes each, not half of one', () => {
  expect(pace(revised, TODAY, 30)).toBe(2);
  expect(paceView({ revised, read: [], today: TODAY, capacity: 20, window: 30 })?.perPage).toBe(2);
  expect(weeklyPace(revised, TODAY, 1)).toEqual([2]);
  expect(timedRevisions(revised, TODAY, 30).list[0]).toMatchObject({ perPage: 2 });
  // Days from before it was kept, and the store app's: as they were.
  expect(pace(untold, TODAY, 30)).toBe(0.5);
  expect(paceView({ revised: untold, read: [], today: TODAY, capacity: 20, window: 30 })?.perPage).toBe(0.5);
});
