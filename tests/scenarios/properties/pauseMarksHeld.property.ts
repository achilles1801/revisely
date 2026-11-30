// A pause mark never begins a line (BEHAVIOUR.md WORD-3): over the whole Qur'an, as the verse sheet's edition writes it (an
// ordinary space before each mark), every mark is held to its word, and nothing else of the text changes.
import { readFileSync } from 'fs';
import { join } from 'path';
import fc from 'fast-check';
import { heldMarks } from '../../../src/components/home/feed/AyahArabic';
import { wordsData } from '../../../src/lib/recite/__fixtures__/quranWords';
import { runs } from './fixtures';

const MARK = /[ۖ-ۜ]/;
const waqf = JSON.parse(readFileSync(join(__dirname, '../../../src/data/quranWaqf.json'), 'utf8')) as { kinds: string; stops: number[] };
const marks = new Map<number, string[]>();
for (let i = 0; i + 1 < waqf.stops.length; i += 2) marks.set(waqf.stops[i], [...(marks.get(waqf.stops[i]) ?? []), waqf.kinds[waqf.stops[i + 1]]]);

/**
 * The whole Qur'an, ayah by ayah, as the edition writes it: ordinary spaces only, a mark after its word's, 36:52's two one after
 * the other, and 18:1's after its word, where the app's has it in the word.
 */
const edition: string[] = [];
let w = 0;
for (const verse of wordsData().uthmani) {
  edition.push(
    verse
      .split(' ')
      .map((word) => {
        const its = marks.get(w++) ?? [];
        const bare = its.reduce((t, mark) => (t.endsWith(mark) ? t.slice(0, -1) : t), word.replace(/\u00a0/g, ' '));
        return [bare, ...its].join(' ');
      })
      .join(' '),
  );
}

it('[WORD-3] no pause mark of the Qur’an can begin a line, and the text is otherwise the edition’s, every ayah', () => {
  expect(edition).toHaveLength(6236);
  let held = 0;
  for (const text of edition) {
    const shown = heldMarks(text);
    expect(shown).not.toMatch(/ [ۖ-ۜ]/);
    // 36:52's second mark has a second space to stand clear of the first.
    expect(shown.replace(/\u00a0+/g, ' ')).toBe(text);
    held += (shown.match(/\u00a0+[ۖ-ۜ]/g) ?? []).length;
    // Held once is held: Home's and Learn's texts come with their marks held already.
    expect(heldMarks(shown)).toBe(shown);
  }
  expect(held).toBe(waqf.stops.length / 2);
});

it('[WORD-3] a mark is held to the word before it, and only a mark is, whatever is around it', () => {
  const part = fc.constantFrom('خَلَقَ', 'سَبْعَ', 'ۖ', 'ۗ', 'ۚ', 'ۛ', 'ۘ', 'ۙ', 'ۜ', '۞', '۩');
  fc.assert(
    fc.property(fc.array(part, { minLength: 1, maxLength: 12 }), (parts) => {
      const text = parts.join(' ');
      const shown = heldMarks(text);
      expect(shown).not.toMatch(/ [ۖ-ۜ]/);
      expect(shown.replace(/[ \u00a0]/g, '')).toBe(text.replace(/[ \u00a0]/g, ''));
      // Every ordinary space that isn't before a mark stays one.
      const free = (s: string) => (s.match(/ +(?![ۖ-ۜ ])/g) ?? []).length;
      expect(free(shown)).toBe(free(text));
      expect(parts.some((p) => MARK.test(p)) || shown === text).toBe(true);
    }),
    { numRuns: runs(200) },
  );
});
