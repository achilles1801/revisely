// Pace's versions (ACT-66): the picker's list, and what a phone that picked one shows.
import { PacePage } from '../../../../../components/pace/PacePage';
import { CURRENT_PACE, ONE_NUMBER_PACE, PACE_VARIANT_KEY, paceFrom, paceVariant, setPaceVariantForTests } from '../../../../../lib/release/paceVariant';
import { PACE_VARIANTS, paceVariantOf } from '..';

afterEach(() => setPaceVariantForTests(undefined));

it('[ACT-66] Original is first, ACT-63’s page, and each version has an id of its own and a label', () => {
  expect(PACE_VARIANTS[0]).toMatchObject({ id: CURRENT_PACE, label: 'Original', component: PacePage });
  expect(new Set(PACE_VARIANTS.map((v) => v.id)).size).toBe(PACE_VARIANTS.length);
  for (const v of PACE_VARIANTS) expect([v.id, /^[a-z0-9-]+$/.test(v.id), v.label.length > 0]).toEqual([v.id, true, true]);
});

it('[ACT-66] Revisely Dev shows One number with nothing picked, a pick made before it became the default included, and for a version that is gone', () => {
  expect(paceFrom(null)).toBe(ONE_NUMBER_PACE);
  expect(paceFrom('')).toBe(ONE_NUMBER_PACE);
  expect(paceFrom('answer')).toBe('answer');
  // Picks kept before Dec 7 2026 were under v1: read no more.
  expect(PACE_VARIANT_KEY).toBe('@revisely_pace_variant:v2');
  expect(paceVariantOf('no-such-version').id).toBe(ONE_NUMBER_PACE);
});

it('[ACT-66] under Jest (as in the store app) Pace shows Original unless a test picks another', () => {
  expect(paceVariant()).toBe(CURRENT_PACE);
  setPaceVariantForTests(PACE_VARIANTS[PACE_VARIANTS.length - 1].id);
  expect(paceVariantOf(paceVariant())).toBe(PACE_VARIANTS[PACE_VARIANTS.length - 1]);
});
