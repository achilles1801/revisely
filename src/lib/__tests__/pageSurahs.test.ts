// A page two or three surahs share counts for each only by that surah's own memorized ayahs on it (MEM-24).
import { ayahsOnPage, suraOf } from '../ayahKeys';
import { lastRevisedRows, suggestedView, type LastRevisedInput } from '../lastRevised';
import { partlyMemorizedAyahs } from '../memorizedAyahs';
import { countsFor, firstSurahOfPage, pagesOfSurahIn, surahSharesOfPage, surahsOfPage } from '../pageSurahs';
import { describeRevised, describeSurahs } from '../pageRanges';
import { memorizedSurahGroups } from '../planDisplay';
import { partShare } from '../pace/answer';
import { partAt } from '../pace/bow';

// Page 235: the end of Hud (11) and the start of Yusuf (12). Page 604: Al-Ikhlas, Al-Falaq and An-Nas (112–114).
const of = (page: number, sura: number) => ayahsOnPage(page).filter((k) => suraOf(k) === sura);
const partly = (page: number, verses: number[]) => ({ pageNumber: page, status: 'in_progress' as const, verses });
const yusufBegun = partlyMemorizedAyahs([partly(235, of(235, 12))]);
const hudEnded = partlyMemorizedAyahs([partly(235, of(235, 11))]);
const nasAlone = partlyMemorizedAyahs([partly(604, of(604, 114))]);

describe('[MEM-24] a shared page counts for a surah only by its own memorized ayahs', () => {
  it('a surah that starts on a shared page, and one that ends on it: each has the page only by its ayahs', () => {
    expect(surahsOfPage(235)).toEqual([11, 12]);
    expect(surahsOfPage(235, yusufBegun)).toEqual([12]);
    expect(surahsOfPage(235, hudEnded)).toEqual([11]);
    expect(countsFor(235, 11, yusufBegun)).toBe(false);
    expect(countsFor(235, 12, yusufBegun)).toBe(true);
    expect(firstSurahOfPage(235, yusufBegun)).toBe(12);
    expect(pagesOfSurahIn(11, [233, 234, 235], yusufBegun)).toEqual([233, 234]);
  });

  it('a page of three surahs in Juz 30: only those with ayahs memorized', () => {
    expect(surahsOfPage(604)).toEqual([112, 113, 114]);
    expect(surahsOfPage(604, nasAlone)).toEqual([114]);
    const two = partlyMemorizedAyahs([partly(604, [...of(604, 113), ...of(604, 114)])]);
    expect(surahsOfPage(604, two)).toEqual([113, 114]);
  });

  it('a page memorized whole, or one not in the partial pages, counts for every surah on it', () => {
    const whole = partlyMemorizedAyahs([{ pageNumber: 235, status: 'memorized' as const }]);
    expect(whole.size).toBe(0);
    expect(surahsOfPage(235, whole)).toEqual([11, 12]);
    expect(surahsOfPage(235, new Map())).toEqual([11, 12]);
  });

  it('a surah’s share of a page is its memorized ayahs’ there, and none without', () => {
    const all = surahSharesOfPage(235);
    const mine = surahSharesOfPage(235, yusufBegun);
    expect([...mine.keys()]).toEqual([12]);
    expect(mine.get(12)).toBeCloseTo(all.get(12)!, 6);
    expect(partShare('surah', 11, 235, yusufBegun)).toBe(0);
    expect(partShare('surah', 12, 235, yusufBegun)).toBeGreaterThan(0);
    expect(partShare('juz', 12, 235, yusufBegun)).toBe(1);
    expect(partAt(235, 'surah', yusufBegun)).toBe(12);
  });

  it('Last revised and Coverage: Yusuf begun on 235 and revised yesterday is Yusuf’s, and Hud has nothing', () => {
    const input: LastRevisedInput = {
      memorized: [235, 236],
      last: (p) => (p === 235 ? '2026-12-06' : null),
      since: () => '2026-12-01',
      today: '2026-12-07',
      partial: yusufBegun,
    };
    const rows = lastRevisedRows('surah', input, { sort: 'mushaf' });
    expect(rows.map((r) => r.number)).toEqual([12]);
    expect(rows[0].pages.map((p) => p.page)).toEqual([235, 236]);
    expect(rows[0].total).toBe(2);
    // Without what is memorized of the page, it is both surahs' (a page memorized whole).
    expect(lastRevisedRows('surah', { ...input, partial: undefined }, { sort: 'mushaf' }).map((r) => r.number)).toEqual([11, 12]);
    expect(suggestedView({ memorized: [235, 236], juzPlan: false, partial: yusufBegun })).toBe('page');
    expect(suggestedView({ memorized: [235, 236], juzPlan: false })).toBe('surah');
  });

  it('the words: a day that starts on Yusuf’s first page is Yusuf, not Hud to Yusuf', () => {
    expect(describeSurahs({ first: 235, last: 237 })).toBe('Hud to Yusuf');
    expect(describeSurahs({ first: 235, last: 237 }, yusufBegun)).toBe('Yusuf');
    expect(describeRevised([235, 236], { partial: yusufBegun })).toBe('Yusuf');
    expect(describeSurahs({ first: 233, last: 235 }, hudEnded)).toBe('Hud');
  });

  it('the plan editor’s memorized surahs: Hud isn’t listed for Yusuf’s ayahs', () => {
    expect(memorizedSurahGroups([235, 236], yusufBegun).map((g) => [g.number, g.pages])).toEqual([[12, [235, 236]]]);
    expect(memorizedSurahGroups([235, 236]).map((g) => g.number)).toEqual([11, 12]);
    expect(memorizedSurahGroups([604], nasAlone).map((g) => g.number)).toEqual([114]);
  });
});
