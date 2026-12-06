// Memorization, "Surah as hero" (MEM-20's picker): the surah he is memorizing as its own mushaf pages, the ayahs memorized written in
// gold and its pages memorized whole as gilt edges, Continue, and the days under it, quiet (components/memorizing/surahHero).

import React from 'react';
import { SurahHero } from '../../../../components/memorizing/surahHero/SurahHero';
import type { MemorizationVariantComponent, MemorizationVariantProps } from './types';

function SurahAsHero({ data, onOpenDay, onEditMemorized }: MemorizationVariantProps) {
  return <SurahHero items={data.memorizations} sessions={data.memorizingSessions} today={data.today} onOpenDay={onOpenDay} onEditMemorized={onEditMemorized} />;
}

export const component: MemorizationVariantComponent | null = SurahAsHero;
