// Today's ayah on Home (HOME-7): the list is the app's own Qur'an text, word for word, and a day picks one.
import { readFileSync } from 'fs';
import { join } from 'path';
import { ayahForDay, HOME_AYAHS } from '../homeAyah';
import { getSurahDisplay } from '../quranData';

describe('the daily ayah', () => {
  const data = JSON.parse(readFileSync(join(__dirname, '../../data/quranWords.dat'), 'utf8')) as { uthmani: string[]; counts: number[] };
  // Each verse's index in mushaf order.
  const start: number[] = [];
  let at = 0;
  for (let s = 1; s <= 114; s++) {
    start[s] = at;
    at += getSurahDisplay(s)!.ayahCount;
  }

  const NBSP = '\u00a0';
  const waqf = JSON.parse(readFileSync(join(__dirname, '../../data/quranWaqf.json'), 'utf8')) as { kinds: string; stops: number[]; quarters: number[] };
  const marks = new Map<number, string>();
  for (let i = 0; i + 1 < waqf.stops.length; i += 2) marks.set(waqf.stops[i], waqf.kinds[waqf.stops[i + 1]]);
  const firstWord: number[] = [0];
  for (const n of data.counts) firstWord.push(firstWord[firstWord.length - 1] + n);
  const key = (a: { sura: number; ayah: number }) => `${a.sura}:${a.ayah}`;

  it('[HOME-7] every ayah is whole, its words quranWords.dat’s and its pause marks quranWaqf.json’s, once each', () => {
    expect(HOME_AYAHS.length).toBeGreaterThanOrEqual(30);
    for (const a of HOME_AYAHS) {
      const v = start[a.sura] + a.ayah - 1;
      const words = data.uthmani[v].split(' ');
      expect(words).toHaveLength(data.counts[v]);
      // Each mark after its word, held to it by a no-break space so no line starts with a mark.
      const expected = words.map((w, i) => w + (marks.has(firstWord[v] + i) ? NBSP + marks.get(firstWord[v] + i) : '')).join(' ');
      expect([key(a), a.arabic]).toEqual([key(a), expected]);
      // None opens a quarter, whose sign (۞) the list would have to carry too.
      expect(waqf.quarters).not.toContain(firstWord[v]);
      expect(a.arabic.length).toBeLessThanOrEqual(130);
    }
    expect(new Set(HOME_AYAHS.map(key)).size).toBe(HOME_AYAHS.length);
    expect(HOME_AYAHS.filter((a) => /[\u06D6-\u06DC]/.test(a.arabic)).map(key)).toEqual(['13:28', '2:153', '2:45', '29:69', '3:8', '50:16']);
  });

  // The marks as the printed page has them, read off its image and entered by hand (Nov 30 2026): after which word, which
  // sign. Not taken from quranWaqf.json, so a fault in that file or in this list shows here. The words were also compared,
  // the same day, with Tanzil's text as quran_transcript 0.6.4 has it (all 30 the same); that copy has no pause marks, so
  // it can't check these.
  const PAGE: Record<string, [word: number, mark: string]> = {
    '13:28': [6, 'ۗ'],
    '2:153': [6, 'ۚ'],
    '2:45': [3, 'ۚ'],
    '29:69': [5, 'ۚ'],
    '3:8': [12, 'ۚ'],
    '50:16': [8, 'ۖ'],
  };
  it('[HOME-7] the pause marks are the printed page’s, and the other ayahs have none', () => {
    for (const a of HOME_AYAHS) {
      // Any pause mark, wherever it is in the word: one joined to its word, or after a plain space, isn't as printed either.
      const found = a.arabic.split(' ').flatMap((w, i) => [...w.matchAll(/\u00a0?[\u06D6-\u06DC]/g)].map((m) => [i + 1, m[0]]));
      const page = PAGE[key(a)];
      expect([key(a), found]).toEqual([key(a), page ? [[page[0], NBSP + page[1]]] : []]);
    }
  });

  it('[HOME-7] one a day: the same all day, the next the day after, round the list', () => {
    expect(ayahForDay('2026-01-01')).toBe(HOME_AYAHS[0]);
    expect(ayahForDay('2026-01-02')).toBe(HOME_AYAHS[1]);
    const n = HOME_AYAHS.length;
    const later = new Date(Date.UTC(2026, 0, 1 + n));
    expect(ayahForDay(later.toISOString().slice(0, 10))).toBe(HOME_AYAHS[0]);
    // Before the list's first day, it still goes round.
    expect(ayahForDay('2025-12-31')).toBe(HOME_AYAHS[n - 1]);
  });
});
