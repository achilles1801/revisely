// Today's ayah (BEHAVIOUR.md HOME-7): whatever the day, its words are the app's Qur'an text and its pause marks the
// mushaf's, from two files kept apart (quranWords.dat has no pause marks; until Nov 30 2026 six ayahs had lost theirs).
import fc from 'fast-check';
import { readFileSync } from 'fs';
import { join } from 'path';
import { ayahForDay } from '../../../src/lib/homeAyah';
import { getSurahDisplay } from '../../../src/lib/quranData';
import { runs } from './fixtures';

const data = (name: string) => JSON.parse(readFileSync(join(__dirname, '../../../src/data', name), 'utf8'));
const words = data('quranWords.dat') as { uthmani: string[]; counts: number[] };
const waqf = data('quranWaqf.json') as { kinds: string; stops: number[] };
const marks = new Map<number, string>();
for (let i = 0; i + 1 < waqf.stops.length; i += 2) marks.set(waqf.stops[i], waqf.kinds[waqf.stops[i + 1]]);

it('[HOME-7] any day’s ayah is whole, with every pause mark the mushaf prints inside it', () => {
  fc.assert(
    fc.property(fc.integer({ min: -400, max: 4000 }), (n) => {
      const { sura, ayah, arabic } = ayahForDay(new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10));
      let verse = ayah - 1;
      for (let s = 1; s < sura; s++) verse += getSurahDisplay(s)!.ayahCount;
      const first = words.counts.slice(0, verse).reduce((a, b) => a + b, 0);
      const whole = words.uthmani[verse].split(' ').map((w, i) => (marks.has(first + i) ? `${w} ${marks.get(first + i)}` : w));
      expect(arabic).toBe(whole.join(' '));
    }),
    { numRuns: runs(200) },
  );
});
