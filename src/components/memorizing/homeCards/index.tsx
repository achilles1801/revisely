// Home's memorizing card, its versions (HOME-17): one line each here. Settings › Testing › Memorizing on Home lists them in this order,
// and Home shows the one picked, Gold thread with none (components/home/feed/TodayRing). Each gets what Original gets
// (ActiveSurahOnHome).

import React, { type ComponentType } from 'react';
import { DEV_DEFAULT_HOME_CARD, GOLD_THREAD_HOME_CARD, ORIGINAL_HOME_CARD, useHomeCard } from '../../../lib/release/homeMemorizingCard';
import { ActiveSurahLine, type ActiveSurahOnHome } from '../HomeMemorizing';
import { GoldThread, QuietLine, SmallRing } from './HomeCards';

export interface HomeCardVersion {
  /** Kept on the phone: never change one once it is in. */
  id: string;
  /** Its row in Settings › Testing › Memorizing on Home, in English (a tester's word, not translated). */
  label: string;
  component: ComponentType<{ active: ActiveSurahOnHome }>;
}

export const HOME_CARDS: readonly HomeCardVersion[] = [
  { id: ORIGINAL_HOME_CARD, label: 'Original', component: ActiveSurahLine }, // i18n-ignore (a tester's row in Settings › Testing)
  { id: 'line', label: 'Quiet line', component: QuietLine }, // i18n-ignore (a tester's row in Settings › Testing)
  { id: GOLD_THREAD_HOME_CARD, label: 'Gold thread', component: GoldThread }, // i18n-ignore (a tester's row in Settings › Testing)
  { id: 'ring', label: 'Small ring', component: SmallRing }, // i18n-ignore (a tester's row in Settings › Testing)
];

/** The version with this id; Gold thread, the default, for one that isn't here (a version taken out). */
export const homeCardOf = (id: string): HomeCardVersion =>
  HOME_CARDS.find((v) => v.id === id) ?? HOME_CARDS.find((v) => v.id === DEV_DEFAULT_HOME_CARD) ?? HOME_CARDS[0];

/** The memorizing card Home shows: the version this phone picked (Original everywhere but Revisely Dev). */
export function ActiveSurahCard({ active }: { active: ActiveSurahOnHome }) {
  const Version = homeCardOf(useHomeCard()).component;
  return <Version active={active} />;
}
