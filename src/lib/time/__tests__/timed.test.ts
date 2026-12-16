import { pace } from '../../activityInsights';
import { timedRevisions } from '../../insightsTaps';
import { weeklyPace } from '../../insightsRange';
import { paceView } from '../../insightsView';
import { timedPageCount, withCreditPages } from '../timed';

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

describe('[ACT-4] [AHEAD-2] a session’s minutes went into the pages it revised ahead or caught up too', () => {
  const own = (k: number) => ({ day: day(k), countsFor: day(k), pages: [1, 2, 3, 4, 5], minutes: 20 });
  // Each day: its five, and five of the next day's with Keep going, credited to it.
  const ahead = (k: number) => ({ day: day(k), countsFor: day(k - 1), pages: [6, 7, 8, 9, 10], minutes: null });
  const days = Array.from({ length: 12 }, (_, k) => [own(k), ahead(k)]).flat();

  it('Pace reads two minutes a page, not four', () => {
    const withCredit = withCreditPages(days);
    expect(timedPageCount(withCredit[0])).toBe(10);
    expect(pace(withCredit, TODAY, 30)).toBeCloseTo(2);
    expect(weeklyPace(withCredit, TODAY, 2).filter((v) => v != null)).toEqual([2, 2]);
    // Before: the credit items have no minutes, and the session's own count left their pages out.
    expect(pace(days, TODAY, 30)).toBeCloseTo(4);
  });

  it('timed pages already known, or no credit: unchanged', () => {
    const known = [{ ...own(0), timedPages: [1, 2] }, ahead(0)];
    expect(withCreditPages(known)[0]).toBe(known[0]);
    const alone = [own(0)];
    expect(withCreditPages(alone)).toEqual(alone);
  });
});
