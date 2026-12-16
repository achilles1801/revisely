import { clearedLine, dayWords, intoLine, kindsLine, passageName, perPageLine, perPageTenths, scoreLine, similarNote, similarTitle, slipNote, weekLabel, weeksSpoken, weeksTakeaway, weeksToDraw } from '../describe';
import { longShortLine } from '../trendWords';
import { NO_KINDS, type SimilarSlip, type SlippingPassage } from '../insights';
import { plainText } from '../../passages';
import { perPageLabel, PER_PAGE_FROM, takePages } from '../../reciteLive/score';
import { i18n } from '../../../i18n';
import { setQuranWordsForTests } from '../../recite/quranWords';
import { quranWords, wordsData } from '../../recite/__fixtures__/quranWords';

const TODAY = '2026-11-16'; // a Monday

const passage = (over: Partial<SlippingPassage> = {}): SlippingPassage => ({
  sura: 18,
  from: 22,
  to: 23,
  words: [
    { w: 1, group: 'word', kind: 'word', sure: 'clear', ayah: [18, 22] },
    { w: 2, group: 'slip', kind: 'harakat', sure: 'clear', ayah: [18, 23] },
  ],
  wordMistakes: 1,
  wrong: 3,
  tries: 4,
  lastDay: '2026-11-14',
  ...over,
});

const similar = (over: Partial<SimilarSlip> = {}): SimilarSlip => ({ from: [2, 48], into: [2, 123], ending: false, times: 2, lastDay: '2026-11-14', also: 0, ...over });

describe('Recite insights in words', () => {
  it('says days as people do', () => {
    expect(dayWords(TODAY, TODAY)).toBe('today');
    expect(dayWords('2026-11-15', TODAY)).toBe('yesterday');
    expect(dayWords('2026-11-14', TODAY)).toBe('Saturday');
    expect(dayWords('2026-11-04', TODAY)).toBe('12 days ago');
  });

  it('names passages by surah and ayahs, never pages', () => {
    expect(plainText(passageName(18, 22, 23))).toBe('Al-Kahf, 4th page · middle');
    expect(plainText(passageName(2, 48, 48))).toBe('Al-Baqarah, 6th page · end');
  });

  it('the figure’s line says how the score moved, or that there were no takes', () => {
    expect(scoreLine({ takes: 14, score: 0.986, earlierScore: 0.972 }, 'in 30 days')).toBe('14 takes · up from 97.2%');
    expect(scoreLine({ takes: 1, score: 0.95, earlierScore: 0.972 }, 'in 30 days')).toBe('1 take · down from 97.2%');
    expect(scoreLine({ takes: 3, score: 0.98, earlierScore: null }, 'in 30 days')).toBe('3 takes');
    expect(scoreLine({ takes: 2, score: 0.9801, earlierScore: 0.9809 }, 'in 30 days')).toBe('2 takes · the same as before');
    expect(scoreLine({ takes: 0, score: null, earlierScore: 0.97 }, 'in 7 days')).toBe('No takes in 7 days');
  });

  it('a passage says how often it went wrong with Smart Tracking on, and when it was last recited with it off', () => {
    expect(slipNote(passage(), true, TODAY)).toBe('2 words still marked · wrong in 3 of 4 takes');
    expect(slipNote(passage(), false, TODAY)).toBe('2 words still marked · last recited Saturday');
    expect(slipNote(passage({ words: [passage().words[0]], wrong: 1, tries: 1 }), true, TODAY)).toBe('1 word still marked · wrong in 1 of 1 take');
  });

  it('a similar ayah names where it went, surah first', () => {
    expect(plainText(similarTitle(similar()))).toBe('Al-Baqarah 48 → 123');
    expect(plainText(similarTitle(similar({ into: [3, 7] })))).toBe("Al-Baqarah 48 → Ali 'Imran 7");
    expect(similarNote(similar(), TODAY)).toBe('You went on with the similar ayah · twice, last on Saturday');
    expect(similarNote(similar({ times: 1, lastDay: TODAY }), TODAY)).toBe('You went on with the similar ayah · today');
    const ending = similar({ from: [113, 3], into: [113, 5], ending: true, times: 1, lastDay: '2026-11-15' });
    expect(plainText(similarTitle(ending))).toBe('Al-Falaq 3');
    expect(plainText(similarNote(ending, TODAY))).toBe('You ended it as ayah 5 ends · yesterday');
  });

  describe('with the ayahs’ words', () => {
    beforeAll(() => setQuranWordsForTests(wordsData()));
    afterAll(() => setQuranWordsForTests(null));

    // iOS takes a line's direction from its first letter outside an isolate. The ayahs' Arabic came first, so the line ran
    // right to left and the "·" before the reference landed at its left edge (the E2E shot of Nov 28 2026).
    it('isolates the ayahs’ Arabic, so a similar ayah’s title reads in the app’s direction', () => {
      const title = similarTitle(similar({ from: [82, 14], into: [83, 23] }));
      expect(title.startsWith('\u2068«')).toBe(true);
      const outside = title.replace(/\u2068[^\u2069]*\u2069/g, '');
      expect(outside).not.toMatch(/\p{Script=Arabic}/u);
      expect(outside).toMatch(/^[^\p{L}]*\p{Script=Latin}/u);
      expect(plainText(title)).toMatch(/»\u2069 → \u2068«.+»\u2069 · Al-Infitar 14 → Al-Mutaffifin 23$/);
    });
  });

  it('a take’s slip into a similar ayah, under its line in Activity (RINS-3), names both by surah', () => {
    expect(plainText(intoLine(similar()))).toBe('You went on with Al-Baqarah 123, a similar ayah');
    expect(plainText(intoLine(similar({ into: [3, 7] })))).toBe("You went on with Ali 'Imran 7, a similar ayah");
    expect(plainText(intoLine(similar({ from: [113, 3], into: [113, 5], ending: true })))).toBe('You ended Al-Falaq 3 as ayah 5 ends');
    expect(plainText(intoLine(similar({ from: [2, 48], into: [3, 7], ending: true })))).toBe("You ended Al-Baqarah 48 as Ali 'Imran 7 ends");
  });

  it('the kinds come words first, and Not clear and tajweed are never counted as mistakes', () => {
    const base = { mistakes: 12, unclear: 4, tajweed: 0, strictTakes: 0 };
    expect(kindsLine({ ...base, kinds: { ...NO_KINDS, wrong: 7, skipped: 3, harakat: 2 } })).toBe(
      'Mostly words: 7 wrong · 3 skipped · 2 harakat. 4 weren’t clear enough to check (not counted).',
    );
    expect(kindsLine({ ...base, mistakes: 3, unclear: 0, kinds: { ...NO_KINDS, wrong: 1, harakat: 2 } })).toBe('Mostly harakat and letters: 1 wrong · 2 harakat.');
    expect(kindsLine({ ...base, mistakes: 2, unclear: 1, kinds: { ...NO_KINDS, letter: 2 } })).toBe(
      'Harakat and letters: 2 letters. 1 wasn’t clear enough to check (not counted).',
    );
    expect(kindsLine({ mistakes: 0, unclear: 0, tajweed: 2, strictTakes: 1, kinds: NO_KINDS })).toBe('No mistakes. 2 tajweed notes (Beta).');
    // Tajweed notes only from Strict takes.
    expect(kindsLine({ mistakes: 0, unclear: 0, tajweed: 2, strictTakes: 0, kinds: NO_KINDS })).toBe('No mistakes.');
  });

  it('cleared words and the weeks for a screen reader', () => {
    expect(clearedLine(6)).toBe('6 words cleared · said right on 2 different days');
    expect(clearedLine(0)).toBeNull();
    expect(weeksSpoken([{ to: '2026-11-02', score: 0.969 }, { to: '2026-11-09', score: null }, { to: TODAY, score: 0.989 }])).toBe(
      'Score by week: 27 Oct 96.9%, 3 Nov no takes, this week 98.9%',
    );
  });

  it('the weeks say in one line how the score moved, and are named by the day they began', () => {
    expect(weekLabel(TODAY, true)).toBe('This week');
    expect(weekLabel('2026-11-09', false)).toBe('3 Nov');
    const w = (score: number | null) => ({ score });
    expect(weeksTakeaway([w(null), w(0.969), w(null), w(0.98), w(0.989)])).toBe('Up from 96.9% 3 weeks ago');
    expect(weeksTakeaway([w(0.991), w(0.98)])).toBe('Down from 99.1% last week');
    expect(weeksTakeaway([w(0.98), w(null), w(0.9805)])).toBe('About the same as 2 weeks ago');
    expect(weeksTakeaway([w(null), w(0.98)])).toBeNull();
    // The last `max` weeks, from the first of them with takes, at least two.
    expect(weeksToDraw([w(null), w(null), w(0.9), w(null), w(0.95)], 8)).toHaveLength(3);
    expect(weeksToDraw([w(0.9), w(0.91), w(0.92), w(0.93), w(0.94)], 4)).toHaveLength(4);
    expect(weeksToDraw([w(0.9), w(null), w(null), w(0.93), w(0.94)], 4)).toHaveLength(2);
    expect(weeksToDraw([w(null), w(null), w(null), w(0.94)], 8)).toHaveLength(2);
  });

  it('the figure gives only the takes once the weeks say how it moved', () => {
    expect(scoreLine({ takes: 14, score: 0.986, earlierScore: 0.972 }, 'in 30 days', false)).toBe('14 takes');
  });
});

describe('Recite insights: mistakes a page in long takes, in words (RECITE-24)', () => {
  const p = (mistakes: number, pages: number) => ({ takes: 1, pages, mistakes });

  it('says the mistakes a page to a tenth, as the take’s summary rounds them', () => {
    expect(perPageLine(null)).toBeNull();
    expect(perPageLine(p(3, 2))).toBe('1.5 mistakes a page when you recite across 2 or more pages');
    expect(perPageLine(p(2, 2))).toBe('1 mistake a page when you recite across 2 or more pages');
    expect(perPageLine(p(7, 3))).toBe('2.3 mistakes a page when you recite across 2 or more pages');
    expect(perPageLine(p(0, 6))).toBe('No mistakes when you recite across 2 or more pages');
    // A mistake over many pages never reads as none.
    expect(perPageLine(p(1, 30))).toBe('Under 0.1 mistakes a page when you recite across 2 or more pages');
    // The summary's figure for the same take (lib/reciteLive/score).
    const words = quranWords();
    for (const [m, first, last] of [[3, 300, 301], [7, 300, 302], [5, 300, 303], [1, 300, 311]]) {
      const take = { from: words.pageRange(first)[0] + 40, to: words.pageRange(last)[1] - 1 };
      expect(perPageLabel(m, take, words)).toBe(`${perPageTenths(p(m, takePages(take, words)))} a page`);
    }
  });

  it('the words say 2 pages, so they change with PER_PAGE_FROM', () => {
    expect(PER_PAGE_FROM).toBe(2);
  });

  it('in Arabic, with Arabic-Indic digits', async () => {
    await i18n.changeLanguage('ar');
    try {
      expect(perPageLine(p(3, 2))).toBe('١٫٥ خطأ في الصفحة حين يمتد تسميعك على صفحتين أو أكثر');
      expect(perPageLine(p(2, 2))).toBe('خطأ واحد في الصفحة حين يمتد تسميعك على صفحتين أو أكثر');
      expect(perPageLine(p(0, 4))).toBe('بلا أخطاء حين يمتد تسميعك على صفحتين أو أكثر');
      expect(perPageLine(p(1, 30))).toBe('أقل من ٠٫١ خطأ في الصفحة حين يمتد تسميعك على صفحتين أو أكثر');
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});

// Majd, Nov 29 2026, of "Takes of 2 pages or more: 1.5 mistakes a page; shorter ones: 0.8.": "reword to make it easier to
// understand".
describe('Recite insights: long takes against shorter ones, as people say it (RECITE-24, ACT-44)', () => {
  it('the figures to a tenth, one mistake in the singular', () => {
    expect(longShortLine(1.5, 0.8)).toBe('1.5 mistakes a page when you recite across 2 or more pages, 0.8 when you stay on one.');
    expect(longShortLine(1, 2)).toBe('1 mistake a page when you recite across 2 or more pages, 2 when you stay on one.');
    expect(longShortLine(0.96, 1.04)).toBe('1 mistake a page when you recite across 2 or more pages, 1 when you stay on one.');
    expect(longShortLine(12.345, 30)).toBe('12.3 mistakes a page when you recite across 2 or more pages, 30 when you stay on one.');
  });

  it('none and a slip over many pages are words, never "0 mistakes" or "<0.1"', () => {
    expect(longShortLine(1.5, 0)).toBe('1.5 mistakes a page when you recite across 2 or more pages, none when you stay on one.');
    expect(longShortLine(0, 0.8)).toBe('No mistakes when you recite across 2 or more pages, 0.8 a page when you stay on one.');
    expect(longShortLine(0, 0)).toBe('No mistakes when you recite across 2 or more pages, and none when you stay on one.');
    expect(longShortLine(0.03, 0.8)).toBe('Under 0.1 mistakes a page when you recite across 2 or more pages, 0.8 when you stay on one.');
    expect(longShortLine(0.8, 0.03)).toBe('0.8 mistakes a page when you recite across 2 or more pages, under 0.1 when you stay on one.');
    expect(longShortLine(0.03, 0)).toBe('Under 0.1 mistakes a page when you recite across 2 or more pages, none when you stay on one.');
    expect(longShortLine(0, 0.03)).toBe('No mistakes when you recite across 2 or more pages, under 0.1 a page when you stay on one.');
  });

  it('in Arabic, each figure with its noun, 1 and 2 as words', async () => {
    await i18n.changeLanguage('ar');
    try {
      expect(longShortLine(1.5, 0.8)).toBe('١٫٥ خطأ في الصفحة حين يمتد تسميعك على صفحتين أو أكثر، و٠٫٨ خطأ حين يبقى في صفحة واحدة.');
      expect(longShortLine(1, 2)).toBe('خطأ واحد في الصفحة حين يمتد تسميعك على صفحتين أو أكثر، وخطآن حين يبقى في صفحة واحدة.');
      expect(longShortLine(2, 1)).toBe('خطآن في الصفحة حين يمتد تسميعك على صفحتين أو أكثر، وخطأ واحد حين يبقى في صفحة واحدة.');
      expect(longShortLine(3, 11)).toBe('٣ أخطاء في الصفحة حين يمتد تسميعك على صفحتين أو أكثر، و١١ خطأً حين يبقى في صفحة واحدة.');
      expect(longShortLine(1.5, 0)).toBe('١٫٥ خطأ في الصفحة حين يمتد تسميعك على صفحتين أو أكثر، وبلا أخطاء حين يبقى في صفحة واحدة.');
      expect(longShortLine(0, 0.8)).toBe('بلا أخطاء حين يمتد تسميعك على صفحتين أو أكثر، و٠٫٨ خطأ في الصفحة حين يبقى في صفحة واحدة.');
      expect(longShortLine(0, 0)).toBe('بلا أخطاء حين يمتد تسميعك على صفحتين أو أكثر، وكذلك حين يبقى في صفحة واحدة.');
      expect(longShortLine(0.03, 0.8)).toBe('أقل من ٠٫١ خطأ في الصفحة حين يمتد تسميعك على صفحتين أو أكثر، و٠٫٨ خطأ حين يبقى في صفحة واحدة.');
      expect(longShortLine(0.8, 0.03)).toBe('٠٫٨ خطأ في الصفحة حين يمتد تسميعك على صفحتين أو أكثر، وأقل من ٠٫١ خطأ حين يبقى في صفحة واحدة.');
    } finally {
      await i18n.changeLanguage('en');
    }
  });
});
