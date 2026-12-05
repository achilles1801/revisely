import { ayahsOnPage } from '../../ayahKeys';
import { getJuzRange } from '../../quranData';
import { JUZ_STARTS, juzAyahs, juzOfAyah, juzOfSurah } from '../juz';
import { firstMarkedDays, newSeals, surahSets } from '../model';
import { readPicks, readSealsSeen, togglePick } from '../picks';

const E = 'madani1405' as const;
const whole = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ pageNumber: from + i, status: 'memorized' as const }));
const juzPages = (j: number) => { const { start, end } = getJuzRange(j); return whole(start, end); };

describe('the thirty juz by the ayah', () => {
  it('begin where the Madani print begins each juz', () => {
    // Every juz but 26 begins a page; Juz 26 begins at Al-Ahqaf, under Al-Jathiyah's last five ayahs on page 502.
    const firsts = Array.from({ length: 30 }, (_, i) => ayahsOnPage(getJuzRange(i + 1).start, E)[0]);
    firsts[25] = ayahsOnPage(502, E).find((k) => k === 46001) ?? firsts[25];
    expect(firsts).toEqual([...JUZ_STARTS]);
  });
  it('hold every ayah once', () => {
    expect(Array.from({ length: 30 }, (_, i) => juzAyahs(i + 1).length).reduce((a, b) => a + b, 0)).toBe(6236);
    expect(juzOfAyah(18074)).toBe(15);
    expect(juzOfAyah(18075)).toBe(16);
    expect(juzOfSurah(12)).toEqual([12, 13]);
    expect(juzOfSurah(25)).toEqual([18, 19]);
  });
});

describe('surahSets', () => {
  it('seals a whole juz and takes the seal away when an ayah of it is un-marked', () => {
    const all30 = juzPages(30);
    expect(surahSets(all30, [], new Map(), E).sealed).toEqual([30]);
    const partly = all30.map((p) => (p.pageNumber === 590 ? { ...p, status: 'in_progress' as const, verses: [ayahsOnPage(590, E)[0]] } : p));
    expect(surahSets(partly, [], new Map(), E).sealed).toEqual([]);
  });
  it('groups picks by the juz they begin in, and finds the juz they would seal', () => {
    const r = surahSets([], [23, 24, 25, 30, 31, 32], new Map(), E);
    expect(r.sets.map((s) => [s.juz, s.cards.map((c) => c.surah)])).toEqual([[18, [23, 24, 25]], [21, [30, 31, 32]]]);
    expect(r.juz[17].sealable).toBe(true);
    expect(r.juz[20].sealable).toBe(false);
    expect(r.featured?.juz).toBe(18);
  });
  it('[SEAL-4] the next seal: of the juz what is memorized and his picks make whole, the one with least left, and the picks it needs', () => {
    // Majd, Dec 5 2026: "the closest to a full set thing should be based off what i currently already have memorized".
    // Juz 15 is Al-Isra and Al-Kahf to 18:74; Juz 18 is Al-Mu'minun, An-Nur and Al-Furqan to 25:20, all but Al-Furqan memorized here.
    const pages = [...whole(342, 359)];
    const r = surahSets(pages, [17, 18, 25], new Map(), E);
    expect(r.nextSeal?.juz).toBe(18);
    expect(r.nextSeal?.picks).toEqual([25]);
    expect(r.nextSeal!.left).toBeCloseTo(r.juz[17].pages - r.juz[17].memorized, 6);
    // Nothing memorized: Juz 15, with both its picks.
    expect(surahSets([], [17, 18], new Map(), E).nextSeal).toMatchObject({ juz: 15, picks: [17, 18] });
    // Picks that seal no juz: none.
    expect(surahSets([], [17, 24], new Map(), E).nextSeal).toBeNull();
  });
  it('numbers started picks by the day their first ayah was marked, and leads with the surah he chose, not the one begun last', () => {
    const pages = [...whole(342, 349), { pageNumber: 350, status: 'in_progress' as const, verses: ayahsOnPage(350, E).slice(0, 2) }];
    const days = new Map([[23, '2026-11-02'], [24, '2026-11-20']]);
    const r = surahSets(pages, [23, 24, 61], days, E, 61);
    expect(r.cards.find((c) => c.surah === 23)).toMatchObject({ done: true, no: 1 });
    expect(r.cards.find((c) => c.surah === 24)).toMatchObject({ done: false, started: true, no: 2 });
    expect(r.cards.find((c) => c.surah === 61)?.no).toBeNull();
    expect(r.current?.surah).toBe(61);
    expect(r.currentJuz).toBe(28);
    expect(r.featured?.juz).toBe(28);
    // None chosen: none is current, whatever is begun.
    expect(surahSets(pages, [23, 24, 61], days, E).current).toBeNull();
    // Chosen and memorized whole: none.
    expect(surahSets(pages, [23, 24, 61], days, E, 23).current).toBeNull();
  });
  it('earns badges by seals and the Quran seal with all 30', () => {
    const r = surahSets(whole(1, 604), [], new Map(), E);
    expect(r.sealed).toHaveLength(30);
    expect(r.quran).toBe(true);
    expect(r.badges.every((b) => b.earned)).toBe(true);
    expect(r.total).toBeCloseTo(1, 6);
  });
  it('reads the first day from the items, ayah items and whole pages alike', () => {
    const days = firstMarkedDays([{ day: '2026-11-05', pages: [582] }, { day: '2026-11-01', pages: [], verses: [78001] }], E);
    expect(days.get(78)).toBe('2026-11-01');
  });
  it('shows each seal once', () => {
    expect(newSeals([17, 18, 29, 30], [17, 29, 30])).toEqual([18]);
  });
});

describe('picks as kept', () => {
  it('reads surah numbers once each and ignores the rest', () => {
    expect(readPicks([24, 23, 23, 0, 115, 1.5, 'x'])).toEqual([23, 24]);
    expect(readPicks(null)).toEqual([]);
    expect(readSealsSeen([18, 31, 17])).toEqual([17, 18]);
    expect(togglePick([23, 24], 24)).toEqual([23]);
    expect(togglePick([24], 23)).toEqual([23, 24]);
  });
});
