import { PACE_MIN_ITEMS, consistency, coverage, dayMarks, dayPattern, dayPreview, growthByMonth, juzUntouchedLongest, lastRevisedByPage, pace } from '../activityInsights';

const TODAY = '2026-11-10';

describe('Activity Insights (C3)', () => {
  it('coverage: the share of memorized pages revised within the window', () => {
    const last = new Map([[1, '2026-11-09'], [2, '2026-11-01']]);
    const memorized = new Set([1, 2, 3, 4]);
    expect(coverage(memorized, last, TODAY, 7)).toBe(0.25);
    expect(coverage(memorized, last, TODAY, 30)).toBe(0.5);
  });

  it('[AHEAD-6] pages revised ahead (or caught up) are revised on the day they were revised, not the day credited', () => {
    // Revised on the 8th for the 12th (Keep going), and on the 9th for the 3rd (a catch-up).
    const last = lastRevisedByPage(
      [
        { day: '2026-11-08', countsFor: '2026-11-12', pages: [9], minutes: null },
        { day: '2026-11-09', countsFor: '2026-11-03', pages: [4], minutes: null },
      ],
      TODAY,
    );
    expect(last.get(9)).toBe('2026-11-08');
    expect(last.get(4)).toBe('2026-11-09');
    // A revision after today (a clock set back) isn't one yet.
    expect(lastRevisedByPage([{ day: '2026-11-30', countsFor: '2026-11-30', pages: [1], minutes: null }], TODAY).has(1)).toBe(false);
  });

  it('juz untouched longest: the juz with the oldest least-recent page, or never', () => {
    const juzOf = (p: number) => (p <= 10 ? 1 : 2);
    const memorized = new Set([1, 2, 11, 12]);
    const last = new Map([[1, '2026-11-09'], [2, '2026-11-09'], [11, '2026-10-01']]);
    // Juz 2 has page 12, never revised: it is untouched for as long as that page is.
    expect(juzUntouchedLongest(juzOf, memorized, last, TODAY)).toEqual({ juz: 2, daysSince: null });
    expect(juzUntouchedLongest(juzOf, new Set([1, 11]), new Map([[1, '2026-11-09'], [11, '2026-10-01']]), TODAY)).toEqual({ juz: 2, daysSince: 40 });
    expect(juzUntouchedLongest(juzOf, new Set([1, 2]), new Map([[1, '2026-11-09'], [2, '2026-11-01']]), TODAY)).toEqual({ juz: 1, daysSince: 9 });
  });

  it('consistency: days with an item in the window, and per weekday', () => {
    const c = consistency([{ day: '2026-11-09' }, { day: '2026-11-09' }, { day: '2026-11-02' }], TODAY, 7);
    expect(c.days).toBe(1);
    expect(c.perWeekday[1] + c.perWeekday[2] + c.perWeekday[3] + c.perWeekday[4] + c.perWeekday[5] + c.perWeekday[6] + c.perWeekday[0]).toBe(1);
  });

  it('growth: pages memorized per month', () => {
    const g = growthByMonth([{ day: '2026-10-05', pages: [1, 2] }, { day: '2026-10-09', pages: [3] }, { day: '2026-11-01', pages: [4] }]);
    expect(g.get('2026-10')).toBe(3);
    expect(g.get('2026-11')).toBe(1);
  });

  it(`pace: shown only with at least ${PACE_MIN_ITEMS} timed items, as minutes per page`, () => {
    const few = Array.from({ length: PACE_MIN_ITEMS - 1 }, () => ({ day: '2026-11-09', pages: [1], minutes: 10 }));
    expect(pace(few, TODAY, 30)).toBeNull();
    const enough = Array.from({ length: PACE_MIN_ITEMS }, () => ({ day: '2026-11-09', pages: [1, 2], minutes: 10 }));
    expect(pace(enough, TODAY, 30)).toBe(5);
  });

  it('day marks: the ring is the share of the day’s assigned pages revised; memorized, read and note as dots', () => {
    const marks = dayMarks('2026-11-09', {
      revised: [{ day: '2026-11-09', countsFor: '2026-11-09', pages: [1, 2], assigned: [1, 2], minutes: null }],
      memorized: [{ day: '2026-11-09', pages: [3] }],
      read: [],
      noteDays: new Set(['2026-11-09']),
    });
    expect(marks).toEqual({ ring: 1, memorized: true, read: false, note: true });
    expect(dayMarks('2026-11-08', { revised: [], memorized: [], read: [], noteDays: new Set() }).ring).toBeNull();
  });

  it('the ring is the share of the assigned pages revised, not of the revised ones', () => {
    const marks = dayMarks('2026-11-09', {
      revised: [{ day: '2026-11-09', countsFor: '2026-11-09', pages: [1, 2], assigned: [1, 2, 3, 4], minutes: null }],
      memorized: [],
      read: [],
      noteDays: new Set(),
    });
    expect(marks.ring).toBe(0.5);
  });

  it('the preview gives a day’s blocks with their figures', () => {
    const p = dayPreview('2026-11-09', {
      revised: [{ day: '2026-11-09', countsFor: '2026-11-09', pages: [1, 2], assigned: [1, 2, 3], minutes: 34 }],
      memorized: [{ day: '2026-11-09', pages: [9] }],
      read: [{ day: '2026-11-09', pages: [5, 6], minutes: 18 }],
      noteDays: new Set(['2026-11-09']),
    });
    expect(p).toEqual({ revised: { done: 2, assigned: 3, pages: [1, 2], ahead: [], minutes: 34 }, memorizedPages: 1, memorized: { ayahs: 4, share: 1 }, workedMinutes: undefined, readPages: 2, readMinutes: 18, notes: true });
  });

  // Majd, Dec 14 2026: one page revised ahead on Saturday, the nine left on Sunday, read "9 of 10".
  it('[ACT-32] [AHEAD-2] a planned page revised ahead on an earlier day counts for its day: the rest revised, it is done', () => {
    const sat = '2026-12-12';
    const sun = '2026-12-13';
    const plan = [573, 574, 575, 576, 577, 578, 579, 580, 581, 582];
    const data = {
      revised: [
        { day: sat, countsFor: sat, pages: [563, 564], assigned: [563, 564], minutes: null },
        { day: sat, countsFor: sun, pages: [573], assigned: [], minutes: null },
        { day: sun, countsFor: sun, pages: plan.slice(1), assigned: plan, minutes: 49 },
      ],
      memorized: [],
      read: [],
      noteDays: new Set<string>(),
    };
    expect(dayMarks(sun, data).ring).toBe(1);
    expect(dayPreview(sun, data).revised).toEqual({ done: 10, assigned: 10, pages: plan.slice(1), ahead: [{ day: sat, pages: [573] }], minutes: 49 });
    // Saturday's own figure is its own plan: the page it revised for Sunday isn't one of them.
    expect(dayPreview(sat, data).revised).toMatchObject({ done: 2, assigned: 2, ahead: [] });
    // Without the rest, the page revised ahead still counts: 1 of 10.
    const only = { ...data, revised: [data.revised[1], { ...data.revised[2], pages: [] }] };
    expect(dayPreview(sun, only).revised).toMatchObject({ done: 1, assigned: 10 });
  });

  it('[ACT-32] [AHEAD-6] a page caught up after its day doesn’t count for it, nor one revised ahead outside its plan', () => {
    const data = {
      revised: [
        { day: '2026-12-13', countsFor: '2026-12-13', pages: [1, 2], assigned: [1, 2, 3, 4], minutes: null },
        // Caught up the next day.
        { day: '2026-12-14', countsFor: '2026-12-13', pages: [3], assigned: [], minutes: null },
        // Revised ahead the day before, but not a page of its plan.
        { day: '2026-12-12', countsFor: '2026-12-13', pages: [9], assigned: [], minutes: null },
      ],
      memorized: [],
      read: [],
      noteDays: new Set<string>(),
    };
    expect(dayPreview('2026-12-13', data).revised).toMatchObject({ done: 2, assigned: 4, ahead: [] });
    expect(dayMarks('2026-12-13', data).ring).toBe(0.5);
  });

  it('the consistency picture: one entry per day of the window, oldest first, true where there was an item', () => {
    const p = dayPattern([{ day: '2026-11-10' }, { day: '2026-11-08' }], '2026-11-10', 3);
    expect(p).toEqual([true, false, true]);
  });
});
