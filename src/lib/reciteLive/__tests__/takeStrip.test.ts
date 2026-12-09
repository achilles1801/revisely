// [RECITE-44] The take's strip on the summary as one page: where each ayah ends and where each finding sits, right to left.
import { placeDots, takeStrip, wordAt } from '../takeStrip';

const words = require('../../recite/__fixtures__/quranWords').quranWords();

describe('[RECITE-44] the take’s strip', () => {
  it('a word’s place on the stretch, 0 at its first word and 1 at its last', () => {
    expect(wordAt(10, 10, 20)).toBe(0);
    expect(wordAt(20, 10, 20)).toBe(1);
    expect(wordAt(15, 10, 20)).toBe(0.5);
    expect(wordAt(7, 7, 7)).toBe(0.5);
  });

  it('An-Naml 23–24: one break, at 23’s end; the findings in word order', () => {
    const [from] = words.verseRange(27, 23);
    const to = words.verseRange(27, 24)[1] - 1;
    const end23 = words.verseRange(27, 23)[1] - 1;
    const strip = takeStrip(words, from, to, [
      { id: 'b', w: to - 2 },
      { id: 'a', w: from + 3 },
    ]);
    expect(strip.ayahEnds).toHaveLength(1);
    expect(strip.ayahEnds[0]).toBeCloseTo((end23 + 0.5 - from) / (to - from));
    expect(strip.dots.map((d) => d.id)).toEqual(['a', 'b']);
  });

  it('dots stay inside the strip and apart, in order, however close their words', () => {
    const at = placeDots([{ id: 'a', at: 0.5 }, { id: 'b', at: 0.5 }, { id: 'c', at: 0.51 }], 200, 14);
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(16);
    expect(at[2] - at[1]).toBeGreaterThanOrEqual(16);
    const end = placeDots([{ id: 'a', at: 1 }, { id: 'b', at: 1 }], 200, 14);
    expect(end[1]).toBe(186);
    expect(end[1] - end[0]).toBeGreaterThanOrEqual(16);
  });
});
