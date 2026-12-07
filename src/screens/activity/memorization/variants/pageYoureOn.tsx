// Memorization, "The page you're on" (MEM-22; picked in MEM-20's picker): the surah being memorized as its mushaf pages, what is memorized lit and the
// rest faint, the week's days driving the page, and Continue (components/activity/MemorizationPageOn).

import React from 'react';
import { MemorizationPageOn } from '../../../../components/activity/MemorizationPageOn';
import type { MemorizationVariantComponent, MemorizationVariantProps } from './types';

function PageYoureOn({ data, onOpenDay, onEditMemorized }: MemorizationVariantProps) {
  return <MemorizationPageOn items={data.memorizations} sessions={data.memorizingSessions} today={data.today} onEditMemorized={onEditMemorized} onOpenDay={onOpenDay} />;
}

export const component: MemorizationVariantComponent | null = PageYoureOn;
