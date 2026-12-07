// Pace's versions (ACT-66): one file each in this folder, one line each here. Settings › Testing › Pace lists them in this order,
// after Current, and Pace's page shows the one picked (components/activity/InsightsView). A version gets what Current gets: the
// account's timed minutes and what it has memorized (PaceData, components/pace/PacePage), and the magnifier in the top bar.

import type { ComponentType } from 'react';
import { AnswerFirst } from '../../../../components/pace/AnswerFirst';
import { OneNumberPace } from '../../../../components/pace/OneNumberPace';
import { PacePage, type PaceData } from '../../../../components/pace/PacePage';
import { CURRENT_PACE, ONE_NUMBER_PACE } from '../../../../lib/release/paceVariant';
import { PaceTouch } from '../../../../components/pace/PaceTouch';

export interface PaceVariantProps extends PaceData {
  /** The magnifier in the page's top bar was tapped: open your find, then call onFound when it closes. */
  finding?: boolean;
  onFound?: () => void;
}

export interface PaceVariant {
  /** Kept on the phone: never change one once it is in. */
  id: string;
  /** Its row in Settings › Testing › Pace, in English (a tester's word, not translated). */
  label: string;
  component: ComponentType<PaceVariantProps>;
}

export const PACE_VARIANTS: readonly PaceVariant[] = [
  { id: CURRENT_PACE, label: 'Current', component: PacePage }, // i18n-ignore (a tester's row in Settings › Testing)
  { id: 'touch', label: 'Touch to ask', component: PaceTouch }, // i18n-ignore (a tester's row in Settings › Testing)
  { id: 'answer', label: 'Answer first', component: AnswerFirst }, // i18n-ignore (a tester's row in Settings › Testing)
  { id: ONE_NUMBER_PACE, label: 'One number', component: OneNumberPace }, // i18n-ignore (a tester's row in Settings › Testing)
  // One line per version, its label marked as Current's is.
];

/** The version with this id; Current for one that isn't here (a version taken out, or none picked). */
export const paceVariantOf = (id: string): PaceVariant => PACE_VARIANTS.find((v) => v.id === id) ?? PACE_VARIANTS[0];
