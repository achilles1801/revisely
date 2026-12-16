// Pace (ACT-63): the question and its answer, from Activity's minutes and no others; the periods; the clock; the words.
import { i18n } from '../../../i18n/instance';
import { shiftDay } from '../../dayKeys';
import { getPagesForJuz } from '../../quranData';
import type { TimeSources } from '../../howLong/times';
import { anyOf, answer, atRate, keptIn, opening, rates, things, type PacePlan, type Thing } from '../answer';
import { faceOf, sweepPath } from '../face';
import { periodOf, periods } from '../periods';
import { clockWords, faceLabels, periodWords, rateRow, saidOf, spokenLine, thingWords, title, under, type Line } from '../words';

const TODAY = '2026-12-02';
const ago = (k: number) => shiftDay(TODAY, -k);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const revised = (k: number, minutes: number | null, pages: number[]) => ({ day: ago(k), countsFor: ago(k), pages, minutes });
const JUZ_30 = getPagesForJuz(30);
const JUZ_29 = getPagesForJuz(29);
const ALL = periods(TODAY, '2026-06-01');
const months = periodOf(ALL, '3m');
const plan: PacePlan = { pages: 43, perDay: 10 };
const said = (lines: Line[]) => lines.map(spokenLine);
afterEach(async () => {
  await i18n.changeLanguage('en');
});

// Juz 30 three times, about fifty minutes each; Juz 29 once with ten pages of 30; reading one sitting.
const sources: TimeSources = {
  ...none,
  revised: [revised(1, 52, JUZ_30), revised(18, 47, JUZ_30), revised(40, 49, JUZ_30), revised(5, 60, [...JUZ_29, ...JUZ_30.slice(0, 10)])],
  read: [{ day: ago(4), pages: range(300, 309), minutes: 25 }],
};
const memorized = [...JUZ_29, ...JUZ_30];
const kept = keptIn(sources, 'revise', months, memorized);

describe('[ACT-63] the answer', () => {
  it('a juz: a day that was exactly it is its time, the middle of three, and the days are the three and the day it shared', () => {
    const a = answer(kept, { of: 'juz', n: 30 }, plan);
    expect([a.minutes, a.about]).toEqual([50 /* not: 49 */ - 1, false]);
    expect(a.days.map((d) => d.day)).toEqual([ago(1), ago(5), ago(18), ago(40)]);
    expect(a.days[1].minutes).toBeCloseTo((60 / 30) * 10, 6);
    expect(a.pages).toEqual({ have: 23, timed: 23 });
  });
  it('a surah of it: about, its share of the days that had it', () => {
    const naba = answer(kept, { of: 'surah', n: 78 }, plan);
    expect(naba.about).toBe(true);
    expect(naba.minutes).toBeGreaterThan(0);
    expect(naba.days.length).toBe(4);
  });
  it('a page: the middle of the days’ minutes over their pages, about, on every day with minutes', () => {
    const a = answer(kept, { of: 'page' }, plan);
    expect(a.about).toBe(true);
    // The middle of 2, 47/23, 49/23 and 52/23.
    expect(a.minutes).toBeCloseTo((47 / 23 + 49 / 23) / 2, 6);
    expect(a.days).toHaveLength(4);
  });
  it('all they have: a page’s time over the plan’s pages; none with no plan', () => {
    expect(answer(kept, { of: 'all' }, plan).minutes).toBeCloseTo(answer(kept, { of: 'page' }, plan).minutes! * 43, 6);
    expect(answer(kept, { of: 'all' }, null).minutes).toBeNull();
  });
  it('a juz under half of it timed isn’t known, and says how much was', () => {
    const k = keptIn({ ...none, revised: [revised(2, 10, JUZ_29.slice(0, 5))] }, 'revise', months, memorized);
    expect(answer(k, { of: 'juz', n: 29 }, plan)).toMatchObject({ minutes: null, pages: { have: 20, timed: 5 } });
  });
  it('a period is a period: this week has only what was this week', () => {
    const week = keptIn(sources, 'revise', periodOf(ALL, 'week'), memorized);
    expect(answer(week, { of: 'juz', n: 30 }, plan).days.map((d) => d.day)).toEqual([ago(1)]);
    expect(answer(week, { of: 'juz', n: 29 }, plan).minutes).toBeNull();
    expect(answer(keptIn(sources, 'revise', periodOf(ALL, '2026-10'), memorized), { of: 'juz', n: 30 }, plan).days.map((d) => d.day)).toEqual([ago(40)]);
  });
  it('reading is its sittings, and a surah read in part says so', () => {
    const k = keptIn(sources, 'read', months, memorized);
    expect(answer(k, { of: 'page' }, plan).minutes).toBe(2.5);
    expect(answer(k, { of: 'surah', n: 18 }, plan).pages!.have).toBeLessThan(12);
  });
});

describe('[ACT-63] what can be asked, and what it opens on', () => {
  it('only what there is: no all without a plan, nothing of reading where nothing was read', () => {
    expect(things(kept, plan)).toEqual({ page: true, juz: [29, 30], surah: expect.arrayContaining([67, 78, 114]), all: true });
    expect(things(kept, null).all).toBe(false);
    expect(things(keptIn(sources, 'read', months, memorized), plan).all).toBe(false);
    expect(anyOf(keptIn(none, 'memorize', months, memorized).days, 'memorize')).toBe(false);
  });
  it('the last one looked at, while it has an answer; else the juz timed most lately; else a surah; else a page', () => {
    expect(opening(kept, plan, { of: 'all' })).toEqual({ of: 'all' });
    expect(opening(kept, plan, { of: 'juz', n: 1 })).toEqual({ of: 'juz', n: 30 });
    expect(opening(kept, plan, null)).toEqual({ of: 'juz', n: 30 });
    const read = keptIn(sources, 'read', months, memorized);
    expect(opening(read, plan, null)).toEqual({ of: 'juz', n: 15 });
    expect(opening(keptIn(none, 'revise', months, memorized), plan, null)).toEqual({ of: 'page' });
  });
});

describe('[ACT-63] the periods', () => {
  it('the last three months, this week from Sunday, last week, and the months back to the first day', () => {
    expect(ALL.map((p) => `${p.key} ${p.from} ${p.to}`)).toEqual([
      '3m 2026-09-03 2026-12-02',
      'week 2026-11-29 2026-12-02',
      'lastWeek 2026-11-22 2026-11-28',
      '2026-12 2026-12-01 2026-12-02',
      '2026-11 2026-11-01 2026-11-30',
      '2026-10 2026-10-01 2026-10-31',
      '2026-09 2026-09-01 2026-09-30',
      '2026-08 2026-08-01 2026-08-31',
      '2026-07 2026-07-01 2026-07-31',
    ]);
  });
  it('a young account: what began before it counts from its first day, and what ended before it isn’t there', () => {
    expect(periods(TODAY, '2026-11-25').map((p) => `${p.key} ${p.from}`)).toEqual(['3m 2026-11-25', 'week 2026-11-29', 'lastWeek 2026-11-25', '2026-12 2026-12-01', '2026-11 2026-11-25']);
    expect(periodOf(periods(TODAY, '2026-11-25'), '2026-10').key).toBe('3m');
  });
  it('their words: in a sentence and in a menu, with the year where it isn’t this one', () => {
    expect([periodWords(ALL[0], TODAY), periodWords(ALL[1], TODAY, true), periodWords(ALL[4], TODAY)]).toEqual(['the last 3 months', 'This week', 'November']);
    expect(periodWords({ key: '2025-12', from: '2025-12-01', to: '2025-12-31' }, '2026-01-10')).toBe('December 2025');
  });
});

describe('[ACT-63] the clock', () => {
  it('an hour round, twelve from three hours, a day from twelve; a whole hour full, never empty', () => {
    expect(faceOf(50)).toEqual({ full: 60, laps: 0, share: 50 / 60 });
    expect(faceOf(60)).toEqual({ full: 60, laps: 0, share: 1 });
    expect(faceOf(90)).toEqual({ full: 60, laps: 1, share: 0.5 });
    expect(faceOf(420)).toEqual({ full: 720, laps: 0, share: 420 / 720 });
    expect(faceOf(1260).full).toBe(1440);
    expect(faceLabels(60)).toEqual(['60 min', '15', '30', '45']);
    expect(faceLabels(720)).toEqual(['12 h', '3 h', '6 h', '9 h']);
  });
  it('the sweep begins at 12 and ends where it says: its round corners add nothing', () => {
    const d = sweepPath(360, 118, 30, 0.25);
    // The points it goes through (an arc's are its last two numbers).
    const xs = [...d.matchAll(/([MLQA])([^MLQAZ]*)/g)].flatMap(([, c, args]) => {
      const n = args.trim().split(/[ ,]+/).map(Number);
      return c === 'A' ? [n[5]] : n.filter((_, i) => i % 2 === 0);
    });
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(180 - 1e-6);
    expect(Math.max(...xs)).toBeLessThanOrEqual(180 + 118 + 15 + 1e-6);
    expect(sweepPath(360, 118, 30, 0)).toBe('');
    // Three minutes is drawn as three: a short one has corners no wider than itself.
    expect(sweepPath(360, 118, 30, 3 / 60)).toMatch(/^M/);
  });
  it('its number: minutes, or hours and minutes; a division of three hours or more to the hour', () => {
    expect(clockWords({ minutes: 50, about: true, days: [] })).toEqual({ hours: null, minutes: '50', unit: 'minutes' });
    expect(clockWords({ minutes: 65, about: false, days: [] })).toEqual({ hours: '1', minutes: '5', unit: null });
    expect(saidOf({ minutes: 425, about: true })).toBe(420);
    expect(saidOf({ minutes: 425, about: false })).toBe(425);
    expect(saidOf({ minutes: 2.4, about: true })).toBe(2);
    // One day's own, as it was kept.
    expect(saidOf({ minutes: 18, about: false, days: [1] })).toBe(18);
    expect(saidOf({ minutes: 18, about: false, days: [1, 2] })).toBe(20);
  });
});

describe('[ACT-63] the words', () => {
  const ask = (thing: Thing, k = kept) => {
    const a = answer(k, thing, plan);
    return [...said(title(k.kind, thing, a, plan)), ...said(under(thing, a, { period: months, today: TODAY, plan, rate: plan.perDay }))];
  };
  it('a juz, a page, all they have, and one not known', () => {
    expect(ask({ of: 'juz', n: 30 })).toEqual(['Revising Juz 30', 'takes 50 minutes', 'on 4 days in the last 3 months']);
    expect(ask({ of: 'page' })).toEqual(['Revising a page', 'takes about 2 minutes', 'on 4 days in the last 3 months']);
    expect(ask({ of: 'all' })).toEqual(['Revising all 43 pages', 'takes about 1 hour 30 minutes', 'at 10 pages a day', '20 minutes a day, for 5 days']);
    const k = keptIn({ ...none, revised: [revised(2, 10, JUZ_29.slice(0, 5))] }, 'revise', months, memorized);
    expect(ask({ of: 'juz', n: 29 }, k)).toEqual(['How long revising Juz 29', 'takes isn’t known', 'Only 5 of its 20 pages were timed', 'on 30 November in the last 3 months']);
  });
  it('once: took; part of it: how much of it; nothing in the period: in it', () => {
    const k = keptIn({ ...none, revised: [revised(3, 18, JUZ_30.slice(0, 8))] }, 'revise', months, JUZ_30.slice(0, 8));
    expect(ask({ of: 'juz', n: 30 }, k)).toEqual(['Revising Juz 30', 'took 18 minutes', '8 of its 23 pages', 'on 29 November in the last 3 months']);
    expect(said(under({ of: 'juz', n: 1 }, answer(k, { of: 'juz', n: 1 }, plan), { period: months, today: TODAY, plan, rate: 10 }))).toEqual(['in the last 3 months']);
  });
  it('the coloured words are the thing, the days, the period and the amount', () => {
    const lines = [...title('revise', { of: 'juz', n: 30 }, answer(kept, { of: 'juz', n: 30 }, plan), plan), ...under({ of: 'all' }, answer(kept, { of: 'all' }, plan), { period: months, today: TODAY, plan, rate: 20 })];
    expect(lines.flat().filter((p) => p.slot).map((p) => `${p.slot}:${p.text.replace(/ /g, ' ')}`)).toEqual(['thing:Juz 30', 'rate:20 pages a day']);
    expect(said(under({ of: 'all' }, answer(kept, { of: 'all' }, plan), { period: months, today: TODAY, plan, rate: 20 }))[1]).toBe('would be 40 minutes a day, for 3 days');
  });
  it('another amount, as its menu has it; only those from a quarter of theirs to four times it', () => {
    expect(rates({ pages: 600, perDay: 20 })).toEqual([5, 10, 15, 20, 30, 40, 60]);
    expect(rates({ pages: 8, perDay: 5 })).toEqual([2, 3, 5]);
    expect(rateRow({ pages: 600, perDay: 20 }, 20, 1260)).toEqual({ label: 'Your 20 pages a day', detail: '40 min a day, 30 days' });
    expect(atRate(100, 40, 10)).toEqual({ aDay: 25, days: 4 });
    expect(atRate(100, 5, 10)).toEqual({ aDay: 100, days: 1 });
  });
  it('the thing as it is said', () => {
    expect([thingWords({ of: 'page' }, plan), thingWords({ of: 'all' }, plan), thingWords({ of: 'surah', n: 78 }, plan), thingWords({ of: 'juz', n: 30 }, plan)]).toEqual(['a page', 'all 43 pages', 'An\u2011Naba', 'Juz 30']);
  });
  it('in Arabic, with no Latin digit', async () => {
    await i18n.changeLanguage('ar');
    for (const line of [...ask({ of: 'juz', n: 30 }), ...ask({ of: 'all' })]) expect(line).not.toMatch(/[0-9a-z]/i);
  });
});
