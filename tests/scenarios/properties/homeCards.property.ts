// Home's memorizing card, its versions (HOME-17): whatever a phone kept as its pick, Home shows a version there is; Gold thread, Revisely
// Dev's default since Dec 7 2026, for anything else.
import fc from 'fast-check';
import { GOLD_THREAD_HOME_CARD, homeCard, homeCardFrom, setHomeCardForTests } from '../../../src/lib/release/homeMemorizingCard';
import { HOME_CARDS, homeCardOf } from '../../../src/components/memorizing/homeCards';
import { runs } from './fixtures';

afterEach(() => setHomeCardForTests(undefined));

it('[HOME-17] any kept pick shows a version there is: itself if it is one, else Gold thread', () => {
  const ids = HOME_CARDS.map((v) => v.id);
  fc.assert(
    fc.property(fc.oneof(fc.constantFrom(...ids), fc.string(), fc.constant(''), fc.constant(null)), (kept) => {
      const shown = homeCardOf(homeCardFrom(kept));
      expect(HOME_CARDS).toContain(shown);
      expect(shown.id).toBe(kept != null && ids.includes(kept) ? kept : GOLD_THREAD_HOME_CARD);
      // The same through what Home reads.
      setHomeCardForTests(homeCardFrom(kept));
      expect(homeCardOf(homeCard())).toBe(shown);
    }),
    { numRuns: runs(200) },
  );
});
