// Memorization, "Collect and seal" (MEM-21, one of MEM-20's picker): his surahs as cards that swipe, the one being memorized with its
// frame filled in gold; the days as one line of gold coins ending at today, a tapped day said in one line; his seals, the pages and ✎
// (components/activity/MemorizationCollect).

import React, { useMemo } from 'react';
import { MemorizationCollect } from '../../../../components/activity/MemorizationCollect';
import type { MemorizationVariantComponent, MemorizationVariantProps } from './types';

function CollectSeal({ data, pages, share, onOpenDay, onEditMemorized }: MemorizationVariantProps) {
  // Further back than the year, once it is loaded (the timeline's "Show …", MEM-14): the line goes back as far.
  const before = data.memorizingEarlier;
  const items = useMemo(() => (before && before.items.length > 0 ? [...before.items, ...data.memorizations] : data.memorizations), [before?.items, data.memorizations]);
  const sessions = useMemo(
    () => (before && before.sessions.length > 0 ? [...before.sessions, ...(data.memorizingSessions ?? [])] : data.memorizingSessions),
    [before?.sessions, data.memorizingSessions],
  );
  return <MemorizationCollect items={items} sessions={sessions} today={data.today} pages={pages} share={share} onEditMemorized={onEditMemorized} onOpenDay={onOpenDay} />;
}

export const component: MemorizationVariantComponent | null = CollectSeal;
