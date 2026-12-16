// Pace's versions (ACT-66): whatever a phone kept as its pick, Pace's page shows a version there is; One number, Revisely Dev's
// default since Dec 7 2026, for anything else.
import fc from 'fast-check';
import { ONE_NUMBER_PACE, paceFrom, setPaceVariantForTests, paceVariant } from '../../../src/lib/release/paceVariant';
import { PACE_VARIANTS, paceVariantOf } from '../../../src/screens/activity/pace/variants';
import { runs } from './fixtures';

afterEach(() => setPaceVariantForTests(undefined));

it('[ACT-66] any kept pick shows a version there is: itself if it is one, else One number', () => {
  const ids = PACE_VARIANTS.map((v) => v.id);
  fc.assert(
    fc.property(fc.oneof(fc.constantFrom(...ids), fc.string(), fc.constant(''), fc.constant(null)), (kept) => {
      const shown = paceVariantOf(paceFrom(kept));
      expect(PACE_VARIANTS).toContain(shown);
      expect(shown.id).toBe(kept != null && ids.includes(kept) ? kept : ONE_NUMBER_PACE);
      // The same through what the page reads.
      setPaceVariantForTests(paceFrom(kept));
      expect(paceVariantOf(paceVariant())).toBe(shown);
    }),
    { numRuns: runs(200) },
  );
});
