// Memorization, "Week bars" (MEM-20, version B): the surah being memorized, one card of week bars swiped week by week with one line a
// tapped day changes, and the pages, seals and ✎ (components/activity/MemorizationWeeks).

import React from 'react';
import { MemorizationWeeks } from '../../../../components/activity/MemorizationWeeks';
import type { MemorizationVariantComponent, MemorizationVariantProps } from './types';

function WeekBars({ data, pages, share, onOpenDay, onEditMemorized }: MemorizationVariantProps) {
  return (
    <MemorizationWeeks
      items={data.memorizations}
      sessions={data.memorizingSessions}
      today={data.today}
      goal={data.memorizingStreak}
      pages={pages}
      share={share}
      onEditMemorized={onEditMemorized}
      onOpenDay={onOpenDay}
    />
  );
}

export const component: MemorizationVariantComponent | null = WeekBars;
