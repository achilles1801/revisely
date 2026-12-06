// Pace's versions (ACT-66): whatever a phone kept as its pick, Pace's page shows a version there is; Current for anything else.
import fc from 'fast-check';
import { CURRENT_PACE, setPaceVariantForTests, paceVariant } from '../../../src/lib/release/paceVariant';
import { PACE_VARIANTS, paceVariantOf } from '../../../src/screens/activity/pace/variants';
import { runs } from './fixtures';

afterEach(() => setPaceVariantForTests(undefined));

it('[ACT-66] any kept pick shows a version there is: itself if it is one, else Current', () => {
  const ids = PACE_VARIANTS.map((v) => v.id);
  fc.assert(
    fc.property(fc.oneof(fc.constantFrom(...ids), fc.string(), fc.constant('')), (kept) => {
      setPaceVariantForTests(kept);
      const shown = paceVariantOf(paceVariant());
      expect(PACE_VARIANTS).toContain(shown);
      expect(shown.id).toBe(ids.includes(kept) ? kept : CURRENT_PACE);
    }),
    { numRuns: runs(200) },
  );
});
