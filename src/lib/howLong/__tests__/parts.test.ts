import { ayahsOnPage } from '../../ayahKeys';
import { getPagesForJuz as pagesOfJuz } from '../../quranData';
import { shiftDay } from '../../dayKeys';
import { pageTimes, parts, stretches, surahsOnPage, whole } from '../parts';
import { dayTimes, type TimeSources } from '../times';

const TODAY = '2026-11-30';
const ago = (k: number) => shiftDay(TODAY, -k);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const revised = (k: number, minutes: number | null, pages: number[], timedPages?: number[]) => ({ day: ago(k), countsFor: ago(k), pages, minutes, ...(timedPages ? { timedPages } : {}) });
const pageMinutes = (list: Parameters<typeof pageTimes>[0]) => new Map([...pageTimes(list)].map(([p, t]) => [p, t.minutes]));
const of = (s: TimeSources, kind: 'revise' | 'read' | 'memorize' = 'revise') => stretches(s, kind, dayTimes(s, TODAY, null));
const JUZ_25 = pagesOfJuz(25);

describe('[ACT-58] the parts of the Qur’an', () => {
  it('a page’s surahs share it, and the shares are the whole page', () => {
    for (const p of [1, 2, 50, 440, 582, 600, 604]) expect([...surahsOnPage(p).values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect([...surahsOnPage(604).keys()]).toEqual([112, 113, 114]);
  });
});

describe('[ACT-58] how long a part takes', () => {
  it('a day that was exactly the juz is its own time, with no "about"; the middle of several', () => {
    const list = of({ ...none, revised: [revised(1, 44, JUZ_25), revised(8, 40, JUZ_25), revised(15, 90, JUZ_25)] });
    expect(parts('juz', list, JUZ_25)).toEqual([{ cut: 'juz', n: 25, minutes: 44, about: false, pages: 20, timed: 20, days: 3 }]);
  });
  it('twenty pages in forty minutes: a surah of five pages of them is about ten', () => {
    // Al-Kahf's pages 293 to 304, in a day of twenty.
    const list = of({ ...none, revised: [revised(1, 40, range(290, 309))] });
    const kahf = parts('surah', list, range(290, 309)).find((p) => p.n === 18)!;
    expect(kahf.about).toBe(true);
    expect(kahf.minutes).toBeCloseTo(2 * kahf.pages, 6);
    expect(kahf.pages).toBeGreaterThan(11);
  });
  it('each by the days that had it, not by one rate: a slower juz is slower', () => {
    const list = of({ ...none, revised: [revised(1, 40, [...JUZ_25, 1]), revised(2, 80, [...pagesOfJuz(26), 1])] });
    const [a, b] = parts('juz', list, [...JUZ_25, ...pagesOfJuz(26)]);
    expect([a.n, b.n, b.minutes / a.minutes > 1.9]).toEqual([25, 26, true]);
  });
  it('half of it timed is enough, and the rest takes as long as that does; under half, nothing', () => {
    const list = of({ ...none, revised: [revised(1, 20, JUZ_25.slice(0, 10)), revised(2, 5, pagesOfJuz(26).slice(0, 5))] });
    expect(parts('juz', list, [...JUZ_25, ...pagesOfJuz(26)]).map((p) => [p.n, p.minutes, p.timed])).toEqual([[25, 40, 10]]);
  });
  it('a part is what they have of it: five pages memorized of a juz are all there is of it', () => {
    const five = JUZ_25.slice(0, 5);
    expect(parts('juz', of({ ...none, revised: [revised(1, 10, five)] }), five)).toEqual([{ cut: 'juz', n: 25, minutes: 10, about: false, pages: 5, timed: 5, days: 1 }]);
  });
  it('pages timed in part of a day are what its minutes went into; pages revised ahead that day are in them, where that isn’t known', () => {
    expect(pageMinutes(of({ ...none, revised: [revised(1, 10, JUZ_25, JUZ_25.slice(0, 5))] }))).toEqual(new Map(JUZ_25.slice(0, 5).map((p) => [p, 2])));
    const ahead = { day: ago(1), countsFor: TODAY, pages: [1, 2], minutes: null };
    expect(pageMinutes(of({ ...none, revised: [revised(1, 10, [3, 4, 5]), ahead] }))).toEqual(new Map([3, 4, 5, 1, 2].map((p) => [p, 2])));
  });
  it('logged by hand, with no minutes: nothing of them; nor reading one page over', () => {
    expect(of({ ...none, revised: [revised(1, null, JUZ_25)] })).toEqual([]);
    expect(of({ ...none, read: [{ day: ago(1), pages: [5], minutes: 20 }] }, 'read')).toEqual([]);
    expect(parts('juz', [], JUZ_25)).toEqual([]);
  });
  it('reading and memorizing the same way: sittings, and the marked days by what was marked', () => {
    const read = of({ ...none, read: [{ day: ago(1), pages: range(293, 304), minutes: 36 }] }, 'read');
    expect(parts('surah', read, range(293, 304)).find((p) => p.n === 18)!.minutes).toBeGreaterThan(30);
    const s: TimeSources = { ...none, memorized: [{ day: ago(1), pages: [582], minutes: 40 }, { day: ago(2), pages: [583], minutes: null }] };
    expect([...pageMinutes(of(s, 'memorize'))]).toEqual([[582, 40]]);
  });
  it('everything set: the day’s pages and the whole round, once a page’s time is known', () => {
    expect(whole(2, 20, 451, 23)).toEqual({ day: 40, round: 902, days: 23, pages: 451 });
    for (const bad of [whole(null, 20, 451, 23), whole(2, 0, 451, 23), whole(2, 20, 0, 0)]) expect(bad).toBeNull();
  });
});

describe('[ACT-58] a page’s own time (SESS-12)', () => {
  const secs = (pages: number[], each: number) => Object.fromEntries(pages.map((p) => [p, each]));
  const timed = (k: number, pages: number[], each: number, minutes = (pages.length * each) / 60) => ({ ...revised(k, minutes, pages), pageSecs: secs(pages, each) });
  it('every page of a juz timed by itself, over any days: its time, with no "about"', () => {
    const list = of({ ...none, revised: [timed(1, JUZ_25.slice(0, 12), 120), timed(2, JUZ_25.slice(12), 90)] });
    const [p] = parts('juz', list, JUZ_25);
    expect([p.minutes, p.about, p.timed, p.days]).toEqual([24 + 12, false, 20, 2]);
  });
  it('its pages’ own times before a day that was exactly it: the reader left, and the timer ran on', () => {
    const list = of({ ...none, revised: [timed(1, JUZ_25, 60, 55)] });
    expect(parts('juz', list, JUZ_25)[0]).toMatchObject({ minutes: 20, about: false, days: 1 });
    // An older day that was exactly it, from before times by page, says less than they do.
    const older = of({ ...none, revised: [timed(1, JUZ_25, 60, 55), revised(8, 40, JUZ_25)] });
    expect(parts('juz', older, JUZ_25)[0]).toMatchObject({ minutes: 20, about: false });
  });
  it('a juz swiped through in a minute is no time of it, though the day was exactly it', () => {
    const through = timed(1, JUZ_25, 3, 1);
    expect(parts('juz', of({ ...none, revised: [through] }), JUZ_25)).toEqual([]);
    expect(parts('juz', of({ ...none, revised: [through, revised(2, 40, JUZ_25)] }), JUZ_25)[0]).toMatchObject({ minutes: 40, about: false, days: 1 });
  });
  it('a page with none of its own makes it "about"; pages with one take it, whatever the day divided would say', () => {
    const list = of({ ...none, revised: [timed(1, JUZ_25.slice(0, 12), 120), revised(2, 80, JUZ_25.slice(12))] });
    const [p] = parts('juz', list, JUZ_25);
    expect([p.minutes, p.about]).toEqual([24 + 80, true]);
    // Slow in the day's minutes (a weak page gone over), and each page says its own.
    const day = of({ ...none, revised: [{ ...revised(1, 60, [10, 11]), pageSecs: { 10: 3000, 11: 600 } }] });
    expect(pageMinutes(day)).toEqual(new Map([[10, 50], [11, 10]]));
  });
  it('the middle of its own times, and never those mixed with a share of a day', () => {
    const list = of({ ...none, revised: [timed(1, [10], 120), timed(2, [10], 180), timed(3, [10], 900), revised(4, 200, [10])] });
    expect(pageMinutes(list)).toEqual(new Map([[10, 3]]));
  });
  it('a page passed over in a few seconds wasn’t revised in them: it says nothing, and no share of the day is put on it', () => {
    const list = of({ ...none, revised: [{ ...revised(1, 4, [10, 11, 12]), pageSecs: { 10: 230, 11: 3 } }] });
    expect(pageMinutes(list)).toEqual(new Map([[10, 230 / 60]]));
    // All of them passed over: nothing at all, rather than a fifth of a second a page.
    const none_ = of({ ...none, revised: [{ ...revised(1, 1, [10, 11, 12]), pageSecs: { 10: 3, 11: 2, 12: 4 } }] });
    expect(pageMinutes(none_)).toEqual(new Map());
  });
  it('what can’t be a page’s time is as if it weren’t kept; a page that isn’t the day’s isn’t in it', () => {
    const odd = of({ ...none, revised: [{ ...revised(1, 4, [10, 11]), pageSecs: { 10: -5, 700: 80, 11: Number.NaN } }] });
    expect(pageMinutes(odd)).toEqual(new Map([[10, 2], [11, 2]]));
    const other = of({ ...none, revised: [{ ...revised(1, 4, [10]), pageSecs: { 10: 120, 99: 600 } }] });
    expect(pageMinutes(other)).toEqual(new Map([[10, 2]]));
  });
  it('a sitting read, the same', () => {
    const list = of({ ...none, read: [{ day: ago(1), pages: [293, 294], minutes: 6, pageSecs: { 293: 240, 294: 120 } }] }, 'read');
    expect(pageMinutes(list)).toEqual(new Map([[293, 4], [294, 2]]));
  });
  it('a surah’s share of a page is that share of its own time, and is "about"', () => {
    const list = of({ ...none, revised: [timed(1, [604], 120)] });
    const [a] = parts('surah', list, [604]);
    expect(a.about).toBe(true);
    expect(a.minutes).toBeCloseTo(2 * a.pages, 6);
  });
  describe('memorizing', () => {
    const session = (k: number, pageSecs: Record<string, number>) => ({ day: ago(k), minutes: 30, pageSecs });
    const entry = (k: number, pages: number[], verses?: number[]) => ({ day: ago(k), pages, minutes: 30, ...(verses ? { verses } : {}) });
    it('a page is learned over days: all of what its sessions gave it, up to the day it was marked', () => {
      const s: TimeSources = { ...none, memorized: [entry(1, [582])], sessions: [session(5, { 582: 1200 }), session(3, { 582: 900, 583: 60 }), session(1, { 582: 300 })] };
      expect(pageMinutes(of(s, 'memorize'))).toEqual(new Map([[582, 40]]));
    });
    it('what it was given after it was marked isn’t memorizing it', () => {
      const s: TimeSources = { ...none, memorized: [entry(3, [582])], sessions: [session(3, { 582: 900 }), session(1, { 582: 6000 })] };
      expect(pageMinutes(of(s, 'memorize'))).toEqual(new Map([[582, 15]]));
    });
    it('part of a page marked: a share of its day until the rest is', () => {
      const its = ayahsOnPage(582);
      const first: TimeSources = { ...none, memorized: [entry(3, [582], its.slice(0, 10))], sessions: [session(3, { 582: 900 })] };
      const [p] = [...pageTimes(of(first, 'memorize'))];
      expect(p[1].own).toBe(false);
      const both: TimeSources = { ...none, memorized: [...first.memorized, entry(1, [582], its.slice(10))], sessions: [...first.sessions, session(1, { 582: 600 })] };
      expect(pageTimes(of(both, 'memorize')).get(582)).toEqual({ minutes: 25, own: true });
    });
  });
});

