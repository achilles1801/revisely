// Pace's versions (ACT-66): the picker's list, and what a phone that picked one shows.
import { PacePage } from '../../../../../components/pace/PacePage';
import { CURRENT_PACE, paceVariant, setPaceVariantForTests } from '../../../../../lib/release/paceVariant';
import { PACE_VARIANTS, paceVariantOf } from '..';

afterEach(() => setPaceVariantForTests(undefined));

it('[ACT-66] Current is first, ACT-63’s page, and each version has an id of its own and a label', () => {
  expect(PACE_VARIANTS[0]).toMatchObject({ id: CURRENT_PACE, label: 'Current', component: PacePage });
  expect(new Set(PACE_VARIANTS.map((v) => v.id)).size).toBe(PACE_VARIANTS.length);
  for (const v of PACE_VARIANTS) expect([v.id, /^[a-z0-9-]+$/.test(v.id), v.label.length > 0]).toEqual([v.id, true, true]);
});

it('[ACT-66] a version that is gone, or none picked, is Current; the store app is always Current', () => {
  expect(paceVariantOf('no-such-version').id).toBe(CURRENT_PACE);
  expect(paceVariant()).toBe(CURRENT_PACE);
  setPaceVariantForTests(PACE_VARIANTS[PACE_VARIANTS.length - 1].id);
  expect(paceVariantOf(paceVariant())).toBe(PACE_VARIANTS[PACE_VARIANTS.length - 1]);
});
