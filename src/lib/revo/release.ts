// Who has Revo (REVO-37): Firestore config/app's `revo`, which the functions read too
// (functions/src/revo/release.ts: the same values, and the server's word is final). Set it with
// functions/scripts/set-app-config.js --revo <testers|everyone|off>.
//   'testers' (unset, or until the phone has read it): previewTester accounts only.
//   'everyone': every signed-in account. Set at the production release, with no new build.
//   'off': nobody, testers included (an emergency).
// Read when first needed, again when the app comes back after REVO_RELEASE_EVERY_MS, and at once when
// the server refuses Revo as paused or not open to the account. The last value is kept on the phone,
// so a launch offline shows what the last one did. Unlike the store checks, TestFlight reads it too.
//
// The same read takes config/app's `revoPatterns` (REVO-40): true once the functions that understand
// the patterns and each day's facts are deployed (the deployed ones refuse fields they don't know), so
// the app sends them only then. Off (unset) until set with set-app-config.js --revo-patterns on; off
// again stops them without a deploy.
//
// And `revoRecite` (the mistake detection release, 1.0.5): true once the functions that take a question's `recitation`
// and Insights' `gaps` from any app are deployed (the ones before refuse both, and with them the whole question). Off
// (unset) until set with set-app-config.js --revo-recite on, on release day after deploying revoAsk,revoDayInReview.
// Revisely Dev sends them regardless: its backend has always taken them.
//
// And `revoTafsirOff` (REVO-48): true switches off Revo's answers from the tafsir alone. The functions answer those
// questions with one sentence whatever the phone has read; the phone, once it has, hides what asks them (the R in the
// mushaf, Ask Revo in a held ayah's menu, the greeting's offer, Settings' two rows, What's new's cards). On while unset.

import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { logger } from '../logger';

export type RevoRelease = 'testers' | 'everyone' | 'off';

export const REVO_RELEASE_EVERY_MS = 10 * 60_000;
const READ_TIMEOUT_MS = 10_000;
export const REVO_RELEASE_KEY = '@revisely_revo_release';
export const REVO_PATTERNS_KEY = '@revisely_revo_patterns';
export const REVO_RECITE_KEY = '@revisely_revo_recite';
export const REVO_TAFSIR_KEY = '@revisely_revo_tafsir';

/** The release a config value gives: 'everyone' and 'off' as written; anything else is 'testers'. */
export function revoReleaseOf(value: unknown): RevoRelease {
  return value === 'everyone' || value === 'off' ? value : 'testers';
}

let release: RevoRelease = 'testers';
let patterns = false;
let recite = false;
let tafsir = true;
let readAt: number | null = null;
let started = false;
let reading: Promise<void> | null = null;
let onReturn: { remove(): void } | null = null;
const listeners = new Set<() => void>();

function set(next: RevoRelease): void {
  if (next === release) return;
  release = next;
  listeners.forEach((l) => l());
}

function setTafsir(on: boolean): void {
  if (on === tafsir) return;
  tafsir = on;
  listeners.forEach((l) => l());
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timed out')), READ_TIMEOUT_MS);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Reads config/app's `revo` when due (every REVO_RELEASE_EVERY_MS), or now with `force`. */
export function refreshRevoRelease(force = false, now = Date.now()): Promise<void> {
  if (reading) return reading;
  if (!force && readAt != null && now - readAt < REVO_RELEASE_EVERY_MS) return Promise.resolve();
  reading = (async () => {
    try {
      const snap = await withTimeout(getDoc(doc(db, 'config', 'app')));
      const next = revoReleaseOf(snap.exists() ? snap.get('revo') : undefined);
      patterns = snap.exists() && snap.get('revoPatterns') === true;
      recite = snap.exists() && snap.get('revoRecite') === true;
      readAt = now;
      setTafsir(!(snap.exists() && snap.get('revoTafsirOff') === true));
      set(next);
      await AsyncStorage.setItem(REVO_RELEASE_KEY, next).catch(() => undefined);
      await AsyncStorage.setItem(REVO_PATTERNS_KEY, patterns ? '1' : '0').catch(() => undefined);
      await AsyncStorage.setItem(REVO_RECITE_KEY, recite ? '1' : '0').catch(() => undefined);
      await AsyncStorage.setItem(REVO_TAFSIR_KEY, tafsir ? '1' : '0').catch(() => undefined);
    } catch (err) {
      // Offline or refused: the last value stands, and the next return tries again.
      logger.warn('Could not read Revo’s release', err);
    }
  })().finally(() => {
    reading = null;
  });
  return reading;
}

/** Once: the value kept on the phone, a read, and a read on each return when due. */
export function startRevoRelease(): void {
  if (started) return;
  started = true;
  void AsyncStorage.getItem(REVO_RELEASE_KEY)
    .then((saved) => {
      // A read that has already answered wins over the kept value.
      if (saved != null && readAt == null) set(revoReleaseOf(saved));
    })
    .catch(() => undefined);
  void AsyncStorage.getItem(REVO_PATTERNS_KEY)
    .then((saved) => {
      if (saved != null && readAt == null) patterns = saved === '1';
    })
    .catch(() => undefined);
  void AsyncStorage.getItem(REVO_RECITE_KEY)
    .then((saved) => {
      if (saved != null && readAt == null) recite = saved === '1';
    })
    .catch(() => undefined);
  void AsyncStorage.getItem(REVO_TAFSIR_KEY)
    .then((saved) => {
      if (saved != null && readAt == null) setTafsir(saved !== '0');
    })
    .catch(() => undefined);
  void refreshRevoRelease(true);
  onReturn = AppState.addEventListener('change', (s) => {
    if (s === 'active') void refreshRevoRelease();
  });
}

function subscribe(listener: () => void): () => void {
  startRevoRelease();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The release as last read (testers until then). */
export const currentRevoRelease = (): RevoRelease => release;

/** Whether the server takes the patterns and each day's facts (REVO-40), as last read (no until then). */
export const revoPatternsOn = (): boolean => patterns;

/** Whether the server takes `recitation` and `gaps` from any app (config/app.revoRecite), as last read (no until then). */
export const revoReciteOn = (): boolean => recite;

/** Whether Revo answers from the tafsir (REVO-48: on unless config/app.revoTafsirOff), as last read. */
export const revoTafsirOn = (): boolean => tafsir;

/** The same, as it changes; starts the reads on first use. */
export function useRevoTafsirOn(): boolean {
  return useSyncExternalStore(subscribe, revoTafsirOn, revoTafsirOn);
}

/** The release as last read (testers until then); starts the reads on first use. */
export function useRevoRelease(): RevoRelease {
  return useSyncExternalStore(subscribe, currentRevoRelease, currentRevoRelease);
}

/** For tests: back to a phone that has read nothing. */
export function resetRevoReleaseForTests(): void {
  release = 'testers';
  patterns = false;
  recite = false;
  tafsir = true;
  readAt = null;
  started = false;
  reading = null;
  onReturn?.remove();
  onReturn = null;
  listeners.clear();
}
