// The take's strip (BEHAVIOUR.md RECITE-44, Revisely Dev): on any stretch of the Qur'an and any findings, each dot is inside
// the strip, in word order, and the breaks are where the stretch's ayat end.
import fc from 'fast-check';
import { quranWords } from '../../../src/lib/recite/__fixtures__/quranWords';
import { placeDots, takeStrip } from '../../../src/lib/reciteLive/takeStrip';
import { runs } from './fixtures';

const words = quranWords();

describe('[RECITE-44] the take drawn as a strip', () => {
  it('any stretch, any findings, any width: dots inside, in order, apart when there is room; one break for each ayah ended within', () => {
    const arb = fc.integer({ min: 0, max: words.count - 400 }).chain((from) =>
      fc.record({
        from: fc.constant(from),
        length: fc.integer({ min: 1, max: 300 }),
        at: fc.uniqueArray(fc.integer({ min: 0, max: 299 }), { maxLength: 12 }),
        width: fc.integer({ min: 160, max: 420 }),
      }),
    );
    fc.assert(
      fc.property(arb, ({ from, length, at, width }) => {
        const to = from + length;
        const findings = at.filter((k) => k <= length).map((k) => ({ id: `w${k}`, w: from + k }));
        const strip = takeStrip(words, from, to, findings);
        // In word order.
        expect(strip.dots.map((d) => d.at)).toEqual([...strip.dots.map((d) => d.at)].sort((a, b) => a - b));
        // The breaks: each ayah that ends inside the stretch, before its last word.
        let ends = 0;
        for (let w = from; w < to; w++) if (words.verseRange(words.ref(w).sura, words.ref(w).ayah)[1] - 1 === w) ends++;
        expect(strip.ayahEnds).toHaveLength(ends);
        const size = 14;
        const x = placeDots(strip.dots, width, size);
        for (let i = 0; i < x.length; i++) {
          expect(x[i]).toBeGreaterThanOrEqual(0);
          expect(x[i]).toBeLessThanOrEqual(width - size);
          if (i > 0) expect(x[i]).toBeGreaterThanOrEqual(x[i - 1]);
        }
        // With room for them all, each is a dot and a gap after the one before.
        if (x.length * (size + 2) <= width) for (let i = 1; i < x.length; i++) expect(x[i] - x[i - 1]).toBeGreaterThanOrEqual(size + 2 - 1e-9);
      }),
      { numRuns: runs(150) },
    );
  });
});
