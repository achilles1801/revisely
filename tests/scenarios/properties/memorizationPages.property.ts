// Memorization's page (MEM-20): whatever a phone kept as its pick, Revisely Dev shows a version there is; Surah as hero, the default
// since Dec 7 2026 (Majd: "yes Surah as hero (Memorization) and One number pace should be the default now"), for anything else.
import fc from 'fast-check';
import { DEV_DEFAULT_PAGE, MEMORIZATION_PAGES, MEMORIZATION_PAGE_KEY, memorizationPage, pageFrom } from '../../../src/lib/release/memorizationPage';
import { runs } from './fixtures';

it('[MEM-20] any kept pick shows a page there is: itself if it is one, else Surah as hero', () => {
  expect(DEV_DEFAULT_PAGE).toBe('surahHero');
  // Picks kept before Dec 7 2026 were under v1: read no more.
  expect(MEMORIZATION_PAGE_KEY).toBe('@revisely_memorization_page:v2');
  fc.assert(
    fc.property(fc.oneof(fc.constantFrom(...MEMORIZATION_PAGES), fc.string(), fc.constant(null)), (kept) => {
      const shown = pageFrom(kept);
      expect(MEMORIZATION_PAGES).toContain(shown);
      expect(shown).toBe(kept != null && (MEMORIZATION_PAGES as readonly string[]).includes(kept) ? kept : 'surahHero');
    }),
    { numRuns: runs(200) },
  );
  // Under the tests, the page as it was unless a test picks another (MEM-14's tests).
  expect(memorizationPage()).toBe('current');
});
