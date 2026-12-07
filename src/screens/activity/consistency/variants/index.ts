// Consistency's versions (ACT-69): one file each in components/activity, one line each here. Settings › Testing › Consistency lists
// them in this order, after Current, and Consistency's page shows the one picked (components/activity/InsightsView). A version gets
// what Current gets: Activity's data (InsightsData), with the range in the page's top bar.

import type { ComponentType } from 'react';
import { ConsistencyPage } from '../../../../components/activity/ConsistencyPage';
import { ConsistencyRings } from '../../../../components/activity/ConsistencyRings';
import type { InsightsData } from '../../../../components/activity/InsightsView';
import { CURRENT_CONSISTENCY, RINGS_CONSISTENCY } from '../../../../lib/release/consistencyVariant';

export interface ConsistencyVariant {
  /** Kept on the phone: never change one once it is in. */
  id: string;
  /** Its row in Settings › Testing › Consistency, in English (a tester's word, not translated). */
  label: string;
  component: ComponentType<{ data: InsightsData; onOpenDay?: (day: string) => void }>;
}

export const CONSISTENCY_VARIANTS: readonly ConsistencyVariant[] = [
  { id: CURRENT_CONSISTENCY, label: 'Current', component: ConsistencyPage }, // i18n-ignore (a tester's row in Settings › Testing)
  { id: RINGS_CONSISTENCY, label: 'Week rings', component: ConsistencyRings }, // i18n-ignore (a tester's row in Settings › Testing)
  // One line per version, its label marked as Current's is.
];

/** The version with this id; Current for one that isn't here (a version taken out, or none picked). */
export const consistencyVariantOf = (id: string): ConsistencyVariant => CONSISTENCY_VARIANTS.find((v) => v.id === id) ?? CONSISTENCY_VARIANTS[0];
