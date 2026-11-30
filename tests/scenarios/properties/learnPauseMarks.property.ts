// Learn's ayahs (BEHAVIOUR.md BEGIN-7): whatever the surah, each ayah's words are the app's Qur'an text and its pause marks the
// mushaf's, from two files kept apart (quranWords.dat has none). Until Nov 30 2026 Learn showed none of the path's 19.
import fc from 'fast-check';
import { readFileSync } from 'fs';
import { join } from 'path';
import { surahText } from '../../../src/lib/beginner/learn';
import { BEGINNER_SURAHS } from '../../../src/lib/beginner/surahs';
import { getSurahDisplay } from '../../../src/lib/quranData';
import { setQuranWordsForTests } from '../../../src/lib/recite/quranWords';
import { wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { runs } from './fixtures';

const words = wordsData();
const waqf = JSON.parse(readFileSync(join(__dirname, '../../../src/data/quranWaqf.json'), 'utf8')) as { kinds: string; stops: number[] };
const marks = new Map<number, string>();
for (let i = 0; i + 1 < waqf.stops.length; i += 2) marks.set(waqf.stops[i], waqf.kinds[waqf.stops[i + 1]]);

beforeAll(() => setQuranWordsForTests(words));
afterAll(() => setQuranWordsForTests(null));

it('[BEGIN-7] every ayah of any surah Learn shows is whole, with every pause mark the mushaf prints inside it, held to its word', async () => {
  await fc.assert(
    fc.asyncProperty(fc.constantFrom(...BEGINNER_SURAHS), async (sura) => {
      const total = getSurahDisplay(sura)!.ayahCount;
      const shown = await surahText(sura, total);
      let verse = 0;
      for (let s = 1; s < sura; s++) verse += getSurahDisplay(s)!.ayahCount;
      let first = words.counts.slice(0, verse).reduce((a, b) => a + b, 0);
      for (let a = 0; a < total; a++) {
        const whole = words.uthmani[verse + a].split(' ').map((w, i) => (marks.has(first + i) ? `${w}\u00a0${marks.get(first + i)}` : w));
        expect([sura, a + 1, shown[a]]).toEqual([sura, a + 1, whole.join(' ')]);
        first += words.counts[verse + a];
      }
      expect(shown).toHaveLength(total);
    }),
    { numRuns: runs(100) },
  );
});
