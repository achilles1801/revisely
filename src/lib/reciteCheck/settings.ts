import { devAreaReleased } from '../release/devFeatures';
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDevVariant } from '../variant';
import { strictReleased } from '../release/mistakeDetection';
import { TRAINING_STORE_DEFAULT, trainingTakesOffered } from '../release/trainingTakes';
import { DEFAULT_TEST_LENGTH, TEST_LENGTHS, type TestLength } from '../reciteLive/testLength';

/**
 * The recitation check's settings, kept on this phone per account (Dev app, testers; not synced: a synced field
 * would need the user document's allowlist and a rules deploy).
 */
export interface ReciteCheckSettings {
  /** Madd munfasil in counts: 2 (qasr), 4 or 5. */
  munfasil: 2 | 4 | 5;
  /** Madd muttasil: 4, 5 or 6. */
  muttasil: 4 | 5 | 6;
  /** Madd aared (at a stop): 0 = any length the reciter keeps, or 2, 4, 6. */
  aared: 0 | 2 | 4 | 6;
  /** Letters and harakat (experimental: on learners it flags many correct words). */
  letters: boolean;
  /**
   * "Help improve mistake detection" (RECITE-26): ask the checker to keep each take, its result and its labels, to train
   * the model. On by default in Revisely Dev; in the store app it counts only once set (`keepSet`), see keepsTakes.
   */
  keep: boolean;
  /**
   * The switch was set on this phone (it, or any change that names it). Until then a kept `keep` is only the old default,
   * written with the other settings: the store app reads TRAINING_STORE_DEFAULT instead (RECITE-26).
   */
  keepSet: boolean;
  /** The AI notice has been shown (it comes before the first check). */
  noticeSeen: boolean;
  /** What a tap on the reader's mic starts (held, it picks): Record, or Recite (the page follows you). */
  mode: 'record' | 'recite';
  /**
   * Recite marks mistakes too (Premium; Majd, Nov 14 2026: one "Mark mistakes" switch under Recite). On from the start
   * for anyone who has it (RECITE-32; Majd, Nov 25 2026: a friend saw no marks until he was told to turn it on), kept as
   * set once set. Without Premium it is shown off and locked, whatever is kept.
   */
  markMistakes: boolean;
  /**
   * Mark mistakes was set on this phone (its switch, or any change that names it) since it came on from the start
   * (RECITE-32). Until then a kept value is only the old default and reads as on.
   */
  markMistakesSet: boolean;
  /** The bar has explained the amber marks once (RECITE-31): never again on this account and phone. */
  amberExplained: boolean;
  /**
   * Mistakes to mark (contract draft 4, Majd): Words and harakat (wrong, skipped and added words, letter and haraka
   * slips) or Strict (the same and tajweed, with the madd settings above).
   */
  level: 'words' | 'strict';
  /** Reciting (Recite, Check) also saves the recitation as the session's recording; off in Settings. */
  saveRecording: boolean;
  /** Words missed in past takes stay lightly marked on the page until said right (lib/reciteMemory); off in Settings. */
  showPast: boolean;
  /** A short sound and a tap as a take marks a mistake (lib/reciteLive/mistakeCue; Majd, Nov 20 2026); off in Settings. */
  mistakeSound: boolean;
  /** How far a spot test goes, in pages (RECITE-8; Settings → Mushaf and Recite → Spot tests). */
  testPages: TestLength;
  /** Where a spot test comes from: one juz of what's memorized, or everything (null). */
  testJuz: number | null;
  /** The line under the header that fills as a test goes (on unless turned off). */
  testProgress: boolean;
  /**
   * Grade the checker (RECITE-39, Revisely Dev; Settings → Testing): Right and Wrong on a finished take's marks, and Missed
   * one here on a word without one, kept for the lab's truth set. On unless turned off.
   */
  truthMarks: boolean;
  /**
   * "Check again at Stop" (ONDEV-6, Revisely Dev; Settings → Testing): the summary at Stop's B, the start frame's
   * `stopCheck`. A mark the final pass finds on a word whose live mark the small check refused is checked again, and left
   * out if refused again. Off (A) unless turned on.
   */
  stopCheck: boolean;
  /**
   * "Takes by their mistakes" (RECITE-40, Revisely Dev; Settings → Testing): after a take, a take is shown by its mistakes,
   * never a percentage coloured like a mistake. Off unless turned on: the percentage (Majd's "percentage score", Nov 21 2026)
   * stays the default until he picks.
   */
  mistakesFirst: boolean;
  /**
   * "Summary on one page" (RECITE-44, Revisely Dev; Settings → Testing): the take's summary as one page, the take drawn as a
   * strip with its findings, one at a time. Off unless turned on.
   */
  summaryPage: boolean;
  /**
   * "Show each word as you reach it" (RECITE-51, Revisely Dev; Settings → Testing): with the page hidden, the word the take
   * has the reciter on shows at once, not once the next word has begun (RECITE-6). Off unless turned on: Majd's Nov 21
   * rule stays the default until he picks (Dec 9 2026, build 34: "It should like real time always follow what I'm saying").
   */
  wordAtPlace: boolean;
  /**
   * "Recited by passage" (RMEM-10, Revisely Dev; Settings → Testing): a day's takes of one stretch are one row in its
   * Recited, its takes a tap away. Off unless turned on.
   */
  recitedByPassage: boolean;
  /**
   * "Calmer Recitation page" (ACT-44, Revisely Dev; Settings → Testing): Insights' Recitation page as one drawing and one line
   * of what's left to fix. Off unless turned on.
   */
  calmRecitation: boolean;
}

/**
 * Whether Strict checks this madd at this length (RECITE-2; the per-rule measurements, Nov 23 2026): munfasil at 4 or
 * 5 counts, and muttasil not yet. Settings says so on the rows it doesn't check.
 */
export const maddChecked = (rule: 'munfasil' | 'muttasil', counts: number): boolean => rule === 'munfasil' && counts !== 2;

export const RECITE_CHECK_DEFAULTS: ReciteCheckSettings = {
  munfasil: 4,
  muttasil: 4,
  aared: 0,
  letters: false,
  keep: true,
  keepSet: false,
  noticeSeen: false,
  mode: 'recite',
  markMistakes: true,
  markMistakesSet: false,
  amberExplained: false,
  level: 'words',
  saveRecording: true,
  showPast: true,
  mistakeSound: true,
  testPages: DEFAULT_TEST_LENGTH,
  testJuz: null,
  testProgress: true,
  truthMarks: true,
  stopCheck: false,
  mistakesFirst: false,
  summaryPage: false,
  wordAtPlace: false,
  recitedByPassage: false,
  calmRecitation: false,
};

/**
 * What "Help improve mistake detection" shows (RECITE-26): Revisely Dev reads the saved value (on by default); the store
 * app reads it only once the user has set it, and TRAINING_STORE_DEFAULT before that, so a `keep` the phone saved with
 * the other settings, never chosen, never opts anyone in.
 */
export const trainingSwitchOn = (s: Pick<ReciteCheckSettings, 'keep' | 'keepSet'>): boolean =>
  isDevVariant() || s.keepSet ? s.keep : TRAINING_STORE_DEFAULT;

/** Whether a take asks the checker to keep it (RECITE-26): the switch is offered here (lib/release/trainingTakes) and on. */
export const keepsTakes = (s: Pick<ReciteCheckSettings, 'keep' | 'keepSet'>): boolean =>
  trainingTakesOffered() && trainingSwitchOn(s);

/** Whether a finished take's marks can be graded (RECITE-39): Revisely Dev only, with its Testing switch on. */
export const gradesMarks = (s: Pick<ReciteCheckSettings, 'truthMarks'>): boolean => isDevVariant() && s.truthMarks;

/**
 * Whether a take asks for the summary at Stop's B (ONDEV-6): Revisely Dev only, a Mark mistakes take (Recite marks nothing),
 * with "Check again at Stop" on. An engine or checker without the small check ignores the field: A.
 */
export const checksAgainAtStop = (mode: 'recite' | 'check', s: Pick<ReciteCheckSettings, 'stopCheck'>): boolean =>
  mode === 'check' && (isDevVariant() ? s.stopCheck : devAreaReleased('reciteExtras'));

let mistakesFirstInTests = false;

/** For tests: show takes by their mistakes where the switch says so (Jest runs as Revisely Dev's score otherwise). */
export function setMistakesFirstForTests(on: boolean): void {
  mistakesFirstInTests = on;
}

/**
 * Whether a finished take is shown by its mistakes (RECITE-40): Revisely Dev only, with "Takes by their mistakes" turned on.
 * Under Jest only where a test turns it on too, so the tests that run as Revisely Dev keep the score they check.
 */
export const takesByMistakes = (s: Pick<ReciteCheckSettings, 'mistakesFirst'>): boolean =>
  (process.env.NODE_ENV !== 'test' || mistakesFirstInTests) && ((isDevVariant() ? s.mistakesFirst : devAreaReleased('picks')) || e2eMistakesFirst());

/** Whether a hidden page shows the word the take has the reciter on at once (RECITE-51): Revisely Dev only, with its switch on. */
export const wordAtPlaceOn = (s: Pick<ReciteCheckSettings, 'wordAtPlace'>): boolean => isDevVariant() && s.wordAtPlace;

/** Whether a take's summary is one page (RECITE-44): Revisely Dev only, with "Summary on one page" on; E2E builds with its link. */
export const summaryOnePage = (s: Pick<ReciteCheckSettings, 'summaryPage'>): boolean =>
  (isDevVariant() ? s.summaryPage : devAreaReleased('picks')) ||
  (process.env.EXPO_PUBLIC_E2E === '1' && (require('../e2e/mistakesFirst') as typeof import('../e2e/mistakesFirst')).e2eSummaryPageOn());

/** E2E builds: as if switched on, with a link (lib/e2e/mistakesFirst): they have no Testing section. Every other build drops this. */
function e2eMistakesFirst(): boolean {
  if (process.env.EXPO_PUBLIC_E2E !== '1') return false;
  return (require('../e2e/mistakesFirst') as typeof import('../e2e/mistakesFirst')).e2eMistakesFirstOn();
}

/** Whether Strict is offered: Revisely Dev's, until its own switch is on (lib/release/mistakeDetection). */
export const strictOffered = (): boolean => isDevVariant() || strictReleased();

/**
 * The level a take checks: Strict only where it is offered, so a Strict kept on a phone (Revisely Dev's settings, or
 * one from before) checks Words & harakat everywhere else.
 */
export const checkLevel = (s: Pick<ReciteCheckSettings, 'level'>): 'words' | 'strict' =>
  s.level === 'strict' && strictOffered() ? 'strict' : 'words';

const KEY = (uid: string) => `@revisely_recite_check:v1:${uid}`;

function pick<T>(v: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(v as T) ? (v as T) : fallback;
}

/** Saved settings over the defaults; anything unknown or damaged falls back. */
export function parseReciteCheckSettings(raw: string | null): ReciteCheckSettings {
  if (!raw) return RECITE_CHECK_DEFAULTS;
  let s: Record<string, unknown>;
  try {
    s = JSON.parse(raw) ?? {};
  } catch {
    return RECITE_CHECK_DEFAULTS;
  }
  const d = RECITE_CHECK_DEFAULTS;
  return {
    munfasil: pick(s.munfasil, [2, 4, 5] as const, d.munfasil),
    muttasil: pick(s.muttasil, [4, 5, 6] as const, d.muttasil),
    aared: pick(s.aared, [0, 2, 4, 6] as const, d.aared),
    letters: typeof s.letters === 'boolean' ? s.letters : d.letters,
    keep: typeof s.keep === 'boolean' ? s.keep : d.keep,
    keepSet: s.keepSet === true && typeof s.keep === 'boolean',
    noticeSeen: s.noticeSeen === true,
    // A kept "check" (the three-way menu before Nov 14 2026) is Recite with mistakes marked.
    mode: s.mode === 'record' ? 'record' : s.mode === 'recite' || s.mode === 'check' ? 'recite' : d.mode,
    // Kept as set once set on this phone (RECITE-32); a value from before (only the old default, off) reads as on.
    markMistakes: s.markMistakesSet === true && typeof s.markMistakes === 'boolean' ? s.markMistakes : d.markMistakes,
    markMistakesSet: s.markMistakesSet === true && typeof s.markMistakes === 'boolean',
    amberExplained: s.amberExplained === true,
    level: pick(s.level, ['words', 'strict'] as const, d.level),
    saveRecording: typeof s.saveRecording === 'boolean' ? s.saveRecording : d.saveRecording,
    showPast: typeof s.showPast === 'boolean' ? s.showPast : d.showPast,
    mistakeSound: typeof s.mistakeSound === 'boolean' ? s.mistakeSound : d.mistakeSound,
    testPages: pick(s.testPages, TEST_LENGTHS, d.testPages),
    testJuz: typeof s.testJuz === 'number' && Number.isInteger(s.testJuz) && s.testJuz >= 1 && s.testJuz <= 30 ? s.testJuz : null,
    testProgress: typeof s.testProgress === 'boolean' ? s.testProgress : d.testProgress,
    truthMarks: typeof s.truthMarks === 'boolean' ? s.truthMarks : d.truthMarks,
    stopCheck: s.stopCheck === true,
    mistakesFirst: s.mistakesFirst === true,
    summaryPage: s.summaryPage === true,
    wordAtPlace: s.wordAtPlace === true,
    recitedByPassage: s.recitedByPassage === true,
    calmRecitation: s.calmRecitation === true,
  };
}

let owner: string | null = null;
let current: ReciteCheckSettings = RECITE_CHECK_DEFAULTS;
/** Changes made while the account's saved settings were still loading: they win over what loads. */
let pending: Partial<ReciteCheckSettings> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Load the account's settings (once per account; a later call for the same account does nothing). */
export function loadReciteCheckSettings(uid: string | null | undefined): void {
  if (!uid || uid === owner) return;
  owner = uid;
  current = RECITE_CHECK_DEFAULTS;
  pending = {};
  emit();
  AsyncStorage.getItem(KEY(uid))
    .then((raw) => {
      if (owner !== uid) return;
      const changed = pending ?? {};
      pending = null;
      current = { ...parseReciteCheckSettings(raw), ...changed };
      emit();
      if (Object.keys(changed).length) AsyncStorage.setItem(KEY(uid), JSON.stringify(current)).catch(() => {});
    })
    .catch(() => {
      pending = null;
    });
}

export function setReciteCheckSettings(uid: string | null | undefined, update: Partial<ReciteCheckSettings>): void {
  if (!uid) return;
  if (owner !== uid) loadReciteCheckSettings(uid);
  // Naming Mark mistakes sets it: kept as it is from then on (RECITE-32).
  if ('markMistakes' in update) update = { ...update, markMistakesSet: true };
  // Naming the training switch sets it: from then on the store app reads what the user chose (RECITE-26).
  if ('keep' in update) update = { ...update, keepSet: true };
  current = { ...current, ...update };
  if (pending) pending = { ...pending, ...update };
  emit();
  AsyncStorage.setItem(KEY(uid), JSON.stringify(current)).catch(() => {});
}

export function useReciteCheckSettings(uid: string | null | undefined): ReciteCheckSettings {
  loadReciteCheckSettings(uid);
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

/** takesByMistakes for the account whose settings are loaded, for a screen that doesn't hold the user (Activity's rows, a shown take). */
export function useTakesByMistakes(): boolean {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  return takesByMistakes(s);
}

/** Whether a day's Recited puts its takes of one stretch in one row (RMEM-10): Revisely Dev only, with its switch on. */
export const recitedPassagesOn = (s: Pick<ReciteCheckSettings, 'recitedByPassage'>): boolean =>
  isDevVariant() ? s.recitedByPassage : devAreaReleased('picks');

/** recitedPassagesOn for the account whose settings are loaded (Activity's day). */
export function useRecitedByPassage(): boolean {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  return recitedPassagesOn(s);
}

/** Whether Insights' Recitation page is the calmer one (ACT-44): Revisely Dev only, with its switch on. */
export const calmRecitationOn = (s: Pick<ReciteCheckSettings, 'calmRecitation'>): boolean =>
  isDevVariant() ? s.calmRecitation : devAreaReleased('picks');

/** calmRecitationOn for the account whose settings are loaded (Insights). */
export function useCalmRecitation(): boolean {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  return calmRecitationOn(s);
}

/** Whether `uid`'s saved settings have been read (or failed to read): until then they are the defaults. */
export function reciteCheckSettingsLoaded(uid: string | null | undefined): boolean {
  return !!uid && owner === uid && pending === null;
}

/** Tests only. */
export function resetReciteCheckSettingsForTests(): void {
  owner = null;
  pending = null;
  current = RECITE_CHECK_DEFAULTS;
}
