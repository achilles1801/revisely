// Which version of Memorization's page this phone shows (MEM-20): Revisely Dev only, picked in Settings › Testing › Memorization page,
// kept on the phone; Current until another is picked. The versions are screens/activity/memorization/variants. An E2E build picks one
// with a link (lib/e2e/memorizationPage).

import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

/** Every version, Current first, in the picker's order. */
export const MEMORIZATION_PAGES = ['current', 'weekBars', 'surahHero', 'pageYoureOn', 'collectSeal', 'lineScrub', 'weekBarsPolished'] as const;
export type MemorizationPageId = (typeof MEMORIZATION_PAGES)[number];

export const MEMORIZATION_PAGE_KEY = '@revisely_memorization_page:v1';
/** The switch before the picker (#1307): on was version B, the week bars. */
const WEEKS_SWITCH_KEY = '@revisely_memorization_weeks:v1';

const isPage = (v: unknown): v is MemorizationPageId => typeof v === 'string' && (MEMORIZATION_PAGES as readonly string[]).includes(v);

let chosen: MemorizationPageId = 'current';
let touched = false;
let forTests: MemorizationPageId | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Two reads, not multiGet: some tests' AsyncStorage stands in without it.
Promise.all([AsyncStorage.getItem(MEMORIZATION_PAGE_KEY), AsyncStorage.getItem(WEEKS_SWITCH_KEY)])
  .then(([page, weeks]) => {
    if (touched) return;
    const next = isPage(page) ? page : weeks === '1' ? 'weekBars' : 'current';
    if (next !== chosen) {
      chosen = next;
      emit();
    }
  })
  .catch(() => undefined);

/** For tests: run as if this version were picked; undefined: as the phone says. */
export function setMemorizationPageForTests(id: MemorizationPageId | undefined): void {
  forTests = id;
  emit();
}

/** The version this phone shows: Revisely Dev's pick (an E2E build: its link's), else Current. */
export function memorizationPage(): MemorizationPageId {
  if (forTests !== undefined) return forTests;
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/memorizationPage') as typeof import('../e2e/memorizationPage')).e2eMemorizationPage();
  return isDevVariant() ? chosen : 'current';
}

/** The pick, from Settings › Testing. */
export function setMemorizationPage(id: MemorizationPageId): void {
  touched = true;
  chosen = id;
  emit();
  AsyncStorage.setItem(MEMORIZATION_PAGE_KEY, id).catch(() => undefined);
}

/** memorizationPage, redrawn as it changes. */
export function useMemorizationPage(): MemorizationPageId {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    memorizationPage,
  );
}

/** Lets the E2E link redraw what reads the pick. */
export function memorizationPageChanged(): void {
  emit();
}
