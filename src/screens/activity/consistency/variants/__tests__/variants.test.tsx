// Consistency's versions (ACT-69): the picker's list, and what a phone that picked one shows.
import { ConsistencyPage } from '../../../../../components/activity/ConsistencyPage';
import { ConsistencyRings } from '../../../../../components/activity/ConsistencyRings';
import { CURRENT_CONSISTENCY, RINGS_CONSISTENCY, consistencyVariant, setConsistencyVariantForTests } from '../../../../../lib/release/consistencyVariant';
import { CONSISTENCY_VARIANTS, consistencyVariantOf } from '..';

afterEach(() => setConsistencyVariantForTests(undefined));

it('[ACT-69] Current is first, ACT-43’s page; Week rings is a version; each has an id of its own and a label', () => {
  expect(CONSISTENCY_VARIANTS[0]).toMatchObject({ id: CURRENT_CONSISTENCY, label: 'Current', component: ConsistencyPage });
  expect(consistencyVariantOf(RINGS_CONSISTENCY)).toMatchObject({ label: 'Week rings', component: ConsistencyRings });
  expect(new Set(CONSISTENCY_VARIANTS.map((v) => v.id)).size).toBe(CONSISTENCY_VARIANTS.length);
  for (const v of CONSISTENCY_VARIANTS) expect([v.id, /^[a-z0-9-]+$/.test(v.id), v.label.length > 0]).toEqual([v.id, true, true]);
});

it('[ACT-69] a version that is gone, or none picked, is Current; the store app is always Current', () => {
  expect(consistencyVariantOf('no-such-version').id).toBe(CURRENT_CONSISTENCY);
  expect(consistencyVariant()).toBe(CURRENT_CONSISTENCY);
  setConsistencyVariantForTests(RINGS_CONSISTENCY);
  expect(consistencyVariantOf(consistencyVariant()).id).toBe(RINGS_CONSISTENCY);
});
