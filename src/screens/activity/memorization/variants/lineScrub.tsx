// Memorization, "The line you scrub" (MEM-23, one of MEM-20's picker's versions): every day of memorizing on one line that slides under a fixed bead, the words
// under it the day it stands on, with the surah being memorized above and the pages, seals and ✎ below
// (components/activity/MemorizationScrub). What was loaded from before the year is on the line too.

import React, { useMemo } from 'react';
import { MemorizationScrub } from '../../../../components/activity/MemorizationScrub';
import type { MemorizationVariantComponent, MemorizationVariantProps } from './types';

function LineScrub({ data, pages, share, onOpenDay, onEditMemorized }: MemorizationVariantProps) {
  const before = data.memorizingEarlier;
  const items = useMemo(() => (before && before.items.length > 0 ? [...before.items, ...data.memorizations] : data.memorizations), [before?.items, data.memorizations]);
  const sessions = useMemo(
    () => (before && before.sessions.length > 0 ? [...before.sessions, ...(data.memorizingSessions ?? [])] : data.memorizingSessions),
    [before?.sessions, data.memorizingSessions],
  );
  return <MemorizationScrub items={items} sessions={sessions} today={data.today} pages={pages} share={share} onEditMemorized={onEditMemorized} onOpenDay={onOpenDay} />;
}

export const component: MemorizationVariantComponent | null = LineScrub;
