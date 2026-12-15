// Which version of Memorization's page this phone shows (MEM-20): Revisely Dev only, picked in Settings › Testing › Memorization page,
// kept on the phone; Surah as hero until another is picked (Majd, Dec 7 2026: "yes Surah as hero (Memorization) and One number pace
// should be the default now"). The versions are screens/activity/memorization/variants. An E2E build picks one
// with a link (lib/e2e/memorizationPage).

import { devAreaReleased } from './devFeatures';
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';

/** Every version, Current first, in the picker's order. */
export const MEMORIZATION_PAGES = ['current', 'weekBars', 'surahHero', 'pageYoureOn', 'collectSeal', 'lineScrub', 'weekBarsPolished'] as const;
export type MemorizationPageId = (typeof MEMORIZATION_PAGES)[number];

/** v2: a pick made before Surah as hero became the default (v1) is dropped, so every Dev phone shows it now (Dec 7 2026). */
export const MEMORIZATION_PAGE_KEY = '@revisely_memorization_page:v2';
/** What was kept before: the v1 pick and the switch before the picker (#1307). Removed at start. */
const BEFORE = ['@revisely_memorization_page:v1', '@revisely_memorization_weeks:v1'];
/** Revisely Dev's page with nothing picked. */
export const DEV_DEFAULT_PAGE: MemorizationPageId = 'surahHero';

const isPage = (v: unknown): v is MemorizationPageId => typeof v === 'string' && (MEMORIZATION_PAGES as readonly string[]).includes(v);

/** The page a phone shows for what it kept: the pick, else the default. */
export const pageFrom = (kept: unknown): MemorizationPageId => (isPage(kept) ? kept : DEV_DEFAULT_PAGE);

let chosen: MemorizationPageId = DEV_DEFAULT_PAGE;
let touched = false;
let forTests: MemorizationPageId | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(MEMORIZATION_PAGE_KEY)
  .then((page) => {
    if (touched) return;
    const next = pageFrom(page);
    if (next !== chosen) {
      chosen = next;
      emit();
    }
  })
  .catch(() => undefined);
// Inside a promise: some tests' AsyncStorage stands in without removeItem.
for (const key of BEFORE)
  Promise.resolve()
    .then(() => AsyncStorage.removeItem(key))
    .catch(() => undefined);

/** For tests: run as if this version were picked; undefined: as the phone says. */
export function setMemorizationPageForTests(id: MemorizationPageId | undefined): void {
  forTests = id;
  emit();
}

/** The version this phone shows: Revisely Dev's pick or its default (an E2E build: its link's); the store app's Current. */
export function memorizationPage(): MemorizationPageId {
  if (forTests !== undefined) return forTests;
  // Under Jest, Current unless a test picks another: the tests of the page as it was (MEM-14) stay as they were.
  if (process.env.NODE_ENV === 'test') return 'current';
  if (process.env.EXPO_PUBLIC_E2E === '1') return (require('../e2e/memorizationPage') as typeof import('../e2e/memorizationPage')).e2eMemorizationPage();
  return isDevVariant() ? chosen : devAreaReleased('picks') ? 'surahHero' : 'current';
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
