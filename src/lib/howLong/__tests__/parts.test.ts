import { getQuranData } from '../../quranData';
import { shiftDay } from '../../dayKeys';
import { juzOfPage, pageMinutes, pagesOfJuz, parts, stretches, surahsOnPage, whole } from '../parts';
import { dayTimes, type TimeSources } from '../times';

const TODAY = '2026-11-30';
const ago = (k: number) => shiftDay(TODAY, -k);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const none: TimeSources = { revised: [], read: [], memorized: [], sessions: [] };
const revised = (k: number, minutes: number | null, pages: number[], timedPages?: number[]) => ({ day: ago(k), countsFor: ago(k), pages, minutes, ...(timedPages ? { timedPages } : {}) });
const of = (s: TimeSources, kind: 'revise' | 'read' | 'memorize' = 'revise') => stretches(s, kind, dayTimes(s, TODAY, null));
const JUZ_25 = pagesOfJuz(25);

describe('[ACT-58] the parts of the Qur’an', () => {
  it('a juz’s pages are the mushaf’s, every page in one juz', () => {
    const data = getQuranData();
    for (const q of data) expect([q.pageNumber, juzOfPage(q.pageNumber)]).toEqual([q.pageNumber, q.juzNumber]);
    expect(range(1, 30).flatMap(pagesOfJuz)).toEqual(range(1, 604));
  });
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
