// Learn's pause marks (BEGIN-7): the app's words keep none, so each the mushaf prints inside an ayah comes from quranWaqf.json,
// over the whole path (38 surahs, 571 ayahs), checked against that file and against the printed pages as they were read.
import { readFileSync } from 'fs';
import { join } from 'path';
import { surahText, withoutPauseMarks } from '../learn';
import { BEGINNER_SURAHS } from '../surahs';
import { ayahCount } from '../../ayahKeys';
import { setQuranWordsForTests } from '../../recite/quranWords';
import { wordsData } from '../../recite/__fixtures__/quranWords';

const NBSP = '\u00a0';
const MARK = /[\u06D6-\u06DC]/;

/**
 * The marks as the printed page has them (the Madani 1405 print), as [surah, ayah, after which word, sign]: entered from a
 * reading of the 24 page images (Nov 30 2026; two sessions read all 24, a third the 11 with marks, all agree), not from
 * quranWaqf.json, so a fault in that file shows here. No independent text was compared: these are readers' eyes.
 */
const PAGE: [number, number, number, string][] = [
  [78, 37, 6, '\u06D6'],
  [78, 38, 5, '\u06D6'],
  [78, 39, 3, '\u06D6'],
  [79, 27, 5, '\u06DA'],
  [82, 19, 6, '\u06D6'],
  [83, 14, 1, '\u06D6'],
  [83, 14, 2, '\u06DC'],
  [83, 26, 2, '\u06DA'],
  [85, 9, 5, '\u06DA'],
  [85, 11, 11, '\u06DA'],
  [87, 7, 4, '\u06DA'],
  [89, 17, 1, '\u06D6'],
  [89, 23, 3, '\u06DA'],
  [98, 5, 13, '\u06DA'],
  [98, 6, 12, '\u06DA'],
  [98, 8, 12, '\u06D6'],
  [98, 8, 17, '\u06DA'],
  [104, 4, 1, '\u06D6'],
  [110, 3, 4, '\u06DA'],
];

describe('[BEGIN-7] Learn’s pause marks', () => {
  const data = wordsData();
  const waqf = JSON.parse(readFileSync(join(__dirname, '../../../data/quranWaqf.json'), 'utf8')) as { kinds: string; stops: number[] };
  const marks = new Map<number, string>();
  for (let i = 0; i + 1 < waqf.stops.length; i += 2) marks.set(waqf.stops[i], waqf.kinds[waqf.stops[i + 1]]);
  // Each ayah's first word, and each surah's first ayah, in mushaf order.
  const firstWord: number[] = [0];
  for (const n of data.counts) firstWord.push(firstWord[firstWord.length - 1] + n);
  const firstAyah: Record<number, number> = {};
  for (let s = 1, at = 0; s <= 114; s++) {
    firstAyah[s] = at;
    at += ayahCount(s);
  }

  let text: Map<number, string[]>;
  beforeAll(async () => {
    setQuranWordsForTests(data);
    text = new Map();
    for (const s of BEGINNER_SURAHS) text.set(s, await surahText(s, ayahCount(s)));
  });
  afterAll(() => setQuranWordsForTests(null));
  const each = () => BEGINNER_SURAHS.flatMap((s) => text.get(s)!.map((ayah, i) => ({ s, a: i + 1, ayah })));

  it('every ayah of the path is its words, with quranWaqf.json’s mark after each that has one, held to it', () => {
    expect(each()).toHaveLength(571);
    for (const { s, a, ayah } of each()) {
      const v = firstAyah[s] + a - 1;
      const words = data.uthmani[v].split(' ');
      expect(words).toHaveLength(data.counts[v]);
      const expected = words.map((w, i) => w + (marks.has(firstWord[v] + i) ? NBSP + marks.get(firstWord[v] + i) : '')).join(' ');
      expect([s, a, ayah]).toEqual([s, a, expected]);
      // Without its marks it is the words alone: what VoiceOver is given.
      expect([s, a, withoutPauseMarks(ayah)]).toEqual([s, a, data.uthmani[v]]);
    }
  });

  it('they are the printed pages’ marks, 19 in 17 ayahs, and no other ayah has one', () => {
    // Any pause mark, wherever it is: one joined to its word, or after a plain space, isn't as printed either.
    const found = each().flatMap(({ s, a, ayah }) =>
      ayah.split(' ').flatMap((w, i) => [...w.matchAll(new RegExp(`${NBSP}?${MARK.source}`, 'g'))].map((m) => [s, a, i + 1, m[0]])),
    );
    const order = (x: unknown[][]) => [...x].sort((p, q) => Number(p[0]) - Number(q[0]) || Number(p[1]) - Number(q[1]) || Number(p[2]) - Number(q[2]));
    expect(order(found)).toEqual(PAGE.map(([s, a, w, m]) => [s, a, w, NBSP + m]));
    expect(found).toHaveLength(19);
    expect(new Set(found.map(([s, a]) => `${s}:${a}`)).size).toBe(17);
  });
});
