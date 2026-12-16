// What a version of Memorization's page gets (MEM-20's picker). Each version is a file beside this one, and draws everything under
// the page's top bar (Memorization, ‹, ?, and ⋯ once there is a goal). "Set a memorizing goal" is drawn above it when there is no
// goal (MEM-17), so a version doesn't draw it.
//
// Beyond these props a version reads, as version B does (components/activity/MemorizationWeeks):
// - the surah being memorized, its progress and the seals: useSurahSets() (hooks/useSurahSets; `model.current`, `model.sealed`);
// - the memorized pages themselves: useApp().pages;
// - navigation: useNavigation<NativeStackNavigationProp<HomeStackParamList>>():
//   Your surahs: navigate('SurahSets') (or { view: 'seals' }, { choose: true });
//   Continue (the memorizing page where he stopped): navigate('QuranReader', { pageNumber: pageOfAyah(firstOpenAyah(surah,
//   new Set(memorizedAyahs(pages)))), memorizing: true }), or onOpenPage(page) below;
//   a day: onOpenDay(day); Edit memorized pages: onEditMemorized().

import type { ComponentType } from 'react';
import type { InsightsData } from '../../../../components/activity/InsightsView';

export interface MemorizationVariantProps {
  /**
   * Activity's data, as Memorization's page has it: `memorizations` (a year of memorization items, each { day, pages, verses }),
   * `memorizingSessions` (MEM-19), `memorizingStreak` (with a goal: the streak, MEM-18), `memorizingGoal`, `leftOff` (the first
   * ayah to go), `memorized` (the set of whole pages), `memorizedJuz`, `memorizingEarlier` (older than the year, loaded on demand),
   * `today` and `firstDay`.
   */
  data: InsightsData;
  /** The pages memorized, a part of a page by its share (MEM-2), and their share of the Qur'an ("17% of the Quran"). */
  pages: number;
  share: string | null;
  /** Opens a day of Activity. */
  onOpenDay?: (day: string) => void;
  /** Opens Memorized pages (Settings › Revision), to edit what is memorized. */
  onEditMemorized?: () => void;
  /** Opens the memorizing page at this page (Pick up, MEM-16); undefined without a goal. */
  onOpenPage?: (page: number) => void;
}

export type MemorizationVariantComponent = ComponentType<MemorizationVariantProps>;
