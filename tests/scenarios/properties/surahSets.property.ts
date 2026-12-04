// Your surahs as the rules see it (BEHAVIOUR.md SEAL-1 to SEAL-3): his picks kept as they are, a seal for every whole juz and none
// for a juz missing one ayah, and pick numbers in the order their first ayah was marked.
import fc from 'fast-check';
import { ayahsOnPage } from '../../../src/lib/ayahKeys';
import { getJuzRange } from '../../../src/lib/quranData';
import { juzAyahs } from '../../../src/lib/surahSets/juz';
import { surahSets } from '../../../src/lib/surahSets/model';
import type { PageMemorization } from '../../../src/lib/memorizedAyahs';
import { readPicks, togglePick } from '../../../src/lib/surahSets/picks';

const E = 'madani1405' as const;
const pagesOfJuz = (j: number) => { const { start, end } = getJuzRange(j); return Array.from({ length: end - start + 1 }, (_, i) => start + i); };

describe('Your surahs', () => {
  it('[SEAL-1] keeps his picks as he left them: each surah once, adding then taking one away gives the list back', () => {
    fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 1, max: 114 }), { maxLength: 114 }), fc.integer({ min: 1, max: 114 }), (raw, s) => {
      const picks = readPicks(raw);
      expect(readPicks(picks)).toEqual(picks);
      const once = togglePick(picks, s);
      expect(togglePick(once, s)).toEqual(picks);
    }));
  });

  it('[SEAL-2] seals exactly the juz that are whole, picked or not, and takes a seal away with one ayah un-marked', () => {
    // Juz 25 and 26 share page 502, so the drawn juz leave them out of the "whole pages" check.
    const juzList = Array.from({ length: 30 }, (_, i) => i + 1).filter((j) => j !== 25 && j !== 26);
    fc.assert(fc.property(fc.subarray(juzList, { maxLength: 6 }), fc.option(fc.constantFrom(...juzList)), (whole, broken) => {
      const pages = whole.flatMap(pagesOfJuz).map((pageNumber) => ({ pageNumber, status: 'memorized' as const }));
      let expected = [...whole].sort((a, b) => a - b);
      let input: PageMemorization[] = pages;
      if (broken != null && whole.includes(broken)) {
        const page = pagesOfJuz(broken)[1];
        const keep = ayahsOnPage(page, E).slice(1);
        input = pages.map((p) => (p.pageNumber === page ? { pageNumber: page, status: 'in_progress' as const, verses: keep } : p));
        expected = expected.filter((j) => j !== broken);
      }
      expect(surahSets(input, [], new Map(), E).sealed).toEqual(expected);
    }), { numRuns: 60 });
    expect(juzAyahs(26)[0]).toBe(46001);
  });

  it('[SEAL-3] numbers his started picks 1, 2, 3… by the day their first ayah was marked, and none that isn’t started', () => {
    const shortOnes = [103, 108, 110, 112, 113, 114];
    fc.assert(fc.property(fc.shuffledSubarray(shortOnes, { minLength: 1 }), fc.integer({ min: 0, max: 6 }), (picks, startedN) => {
      const started = picks.slice(0, startedN);
      const pages = [{ pageNumber: 601, status: 'memorized' as const }, { pageNumber: 602, status: 'memorized' as const }, { pageNumber: 603, status: 'memorized' as const }, { pageNumber: 604, status: 'memorized' as const }]
        .filter(() => started.length > 0);
      const days = new Map(started.map((s, i) => [s, `2026-11-${String(10 + i).padStart(2, '0')}`]));
      const r = surahSets(pages, picks, days, E);
      const numbered = r.cards.filter((c) => c.no != null).sort((a, b) => (a.no ?? 0) - (b.no ?? 0));
      expect(numbered.map((c) => c.no)).toEqual(numbered.map((_, i) => i + 1));
      for (const c of r.cards) expect(c.no != null).toBe(c.started);
    }), { numRuns: 60 });
  });
});

describe('the moments', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { nextMoment } = require('../../../src/lib/surahSets/moments') as typeof import('../../../src/lib/surahSets/moments');
  const juzList = [17, 18, 28, 29, 30];
  const modelOf = (sealed: number[]) => surahSets(sealed.flatMap(pagesOfJuz).map((pageNumber) => ({ pageNumber, status: 'memorized' as const })), [], new Map(), E);
  it('[SEAL-6] a juz newly whole is shown once, ever; an account that never kept its seals is shown none, and keeps what is whole', () => {
    fc.assert(fc.property(fc.subarray(juzList), fc.subarray(juzList), fc.option(fc.subarray(juzList), { nil: undefined }), (was, now, seen) => {
      const before = modelOf(was);
      const after = modelOf(now);
      const step = nextMoment(before, after, seen);
      if (seen === undefined) {
        expect(step.moment).toBeNull();
        expect(step.seen).toEqual(after.sealed);
        return;
      }
      const fresh = after.sealed.filter((j) => !seen.includes(j));
      if (fresh.length) {
        expect(step.moment).toEqual({ kind: 'juz', juz: fresh[fresh.length - 1] });
        expect(step.seen).toEqual([...new Set([...seen, ...fresh])].sort((a, b) => a - b));
        // Shown, it is never shown again.
        expect(nextMoment(after, after, step.seen ?? []).moment).toBeNull();
      } else {
        expect(step.moment?.kind === 'juz').toBe(false);
      }
    }), { numRuns: 40 });
  });
});

describe('the surah he is memorizing', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { activeAyah, firstOpenAyah } = require('../../../src/lib/surahSets/start') as typeof import('../../../src/lib/surahSets/start');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { juzOfAyah } = require('../../../src/lib/surahSets/juz') as typeof import('../../../src/lib/surahSets/juz');
  // Al-Isra (17) begun on page 282, An-Nur (24) on page 350; Al-Kahf (18) whole. Left off in Al-Baqarah.
  const isra = { pageNumber: 282, status: 'in_progress' as const, verses: ayahsOnPage(282, E).slice(0, 2) };
  const nur = { pageNumber: 350, status: 'in_progress' as const, verses: ayahsOnPage(350, E).slice(0, 1) };
  const kahf = Array.from({ length: 12 }, (_, i) => ({ pageNumber: 293 + i, status: 'memorized' as const }));
  const baqarah = 2058;

  it('[SEAL-3] [SEAL-9] one surah at a time: the one he chose, while not memorized whole, is where memorizing goes on; none chosen, where he left off', () => {
    fc.assert(fc.property(fc.constantFrom(null, 17, 18, 24, 56), fc.boolean(), fc.boolean(), (active, withIsra, withNur) => {
      const pages = [...(withIsra ? [isra] : []), ...(withNur ? [nur] : []), ...kahf];
      const memorized = new Set(pages.flatMap((p) => ('verses' in p ? p.verses : ayahsOnPage(p.pageNumber, E))));
      const at = activeAyah(active, memorized, baqarah);
      // Whatever else is begun (Al-Isra, An-Nur), it is the chosen one, never "the latest begun".
      if (active == null || active === 18) expect(at).toBe(baqarah);
      else expect(at).toBe(firstOpenAyah(active, memorized));
      const model = surahSets(pages, [17, 18, 24, 56], new Map(), E, active);
      if (active == null || active === 18) {
        expect(model.current).toBeNull();
        expect(model.currentJuz).toBeNull();
      } else {
        expect(model.current?.surah).toBe(active);
        expect(model.currentJuz).toBe(juzOfAyah(firstOpenAyah(active, memorized)));
        // The set it leads with holds it (SEAL-4).
        expect(model.featured?.cards.some((c) => c.surah === active)).toBe(true);
      }
    }));
    expect(firstOpenAyah(17, new Set())).toBe(17001);
  });

  it('[SEAL-3] a surah chosen that is not one of his picks is none', () => {
    expect(surahSets([], [24], new Map(), E, 17).current).toBeNull();
  });
});
