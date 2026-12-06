// The versions of Memorization's page (MEM-20; Majd, Dec 6 2026: "can we just build all the mocks into dev with a toggle in settings for
// me to pick? it's hard to see it just from a mock itself especially when it comes to functionality and ease of use"). Settings ›
// Testing › Memorization page lists Current, then these, in this order; one not built yet (its `component` null) shows as Coming.
// Revisely Dev only, kept on the phone (lib/release/memorizationPage).
//
// Each version is its own file beside this one, which exports `component`: build yours there and nothing here changes. A new version
// is an id in lib/release/memorizationPage's MEMORIZATION_PAGES, its label below and in i18n settings.testing.memorizationPage, and a
// line in VERSIONS.

import { t } from '../../../../i18n';
import type { MemorizationPageId } from '../../../../lib/release/memorizationPage';
import type { MemorizationVariantComponent } from './types';
import { component as weekBars } from './weekBars';
import { component as surahHero } from './surahHero';
import { component as pageYoureOn } from './pageYoureOn';
import { component as collectSeal } from './collectSeal';
import { component as lineScrub } from './lineScrub';
import { component as weekBarsPolished } from './weekBarsPolished';

export type { MemorizationVariantComponent, MemorizationVariantProps } from './types';

type Version = Exclude<MemorizationPageId, 'current'>;

/** The versions after Current, in the picker's order. */
export const VERSIONS: readonly { id: Version; component: MemorizationVariantComponent | null }[] = [
  { id: 'weekBars', component: weekBars },
  { id: 'surahHero', component: surahHero },
  { id: 'pageYoureOn', component: pageYoureOn },
  { id: 'collectSeal', component: collectSeal },
  { id: 'lineScrub', component: lineScrub },
  { id: 'weekBarsPolished', component: weekBarsPolished },
];

/** The page a version draws; null for Current, or one not built yet (the page as it is, MEM-14). */
export function memorizationVersion(id: MemorizationPageId): MemorizationVariantComponent | null {
  return VERSIONS.find((v) => v.id === id)?.component ?? null;
}

/** Its row's name in the picker. */
export function memorizationPageLabel(id: MemorizationPageId): string {
  switch (id) {
    case 'current':
      return t('settings.testing.memorizationPage.current');
    case 'weekBars':
      return t('settings.testing.memorizationPage.weekBars');
    case 'surahHero':
      return t('settings.testing.memorizationPage.surahHero');
    case 'pageYoureOn':
      return t('settings.testing.memorizationPage.pageYoureOn');
    case 'collectSeal':
      return t('settings.testing.memorizationPage.collectSeal');
    case 'lineScrub':
      return t('settings.testing.memorizationPage.lineScrub');
    case 'weekBarsPolished':
      return t('settings.testing.memorizationPage.weekBarsPolished');
  }
}
