// What's memorized, chosen by the ayah (MEM-1), as a picker holds it before saving: the beginner's setup list and the
// classic picker it opens (BEGIN-1, BEGIN-9), and every memorized picker marking by the ayah (MEM-13; Majd, Nov 28 2026:
// "ticking a surah as memorized means they literally only memorized that surah"). A surah ticked is its own ayahs, never
// its whole page (An-Nas, Al-Falaq and Al-Ikhlas share the last page), so every list on one choice agrees. It is kept as
// what changes on the account (ayahs added, ayahs taken off), so what the account already has stays as it is until the
// choice changes it, and pages that load late are read as they arrive.

import { ayahsOnPage, suraOf, type AyahKey } from './ayahKeys';
import { getPagesForSurah } from './quranData';
import { surahAyahs } from './beginner/surahs';

export interface AyahChoice {
  /** Chosen, and not memorized on the account. */
  added: ReadonlySet<AyahKey>;
  /** Memorized on the account, and no longer chosen. */
  removed: ReadonlySet<AyahKey>;
}

export const NO_CHANGE: AyahChoice = { added: new Set(), removed: new Set() };

/** Whether an ayah is chosen: memorized and not taken off, or added. */
export function isChosen(saved: ReadonlySet<AyahKey>, choice: AyahChoice, key: AyahKey): boolean {
  return choice.added.has(key) || (saved.has(key) && !choice.removed.has(key));
}

/** Every ayah chosen. */
export function chosenAyahs(saved: ReadonlySet<AyahKey>, choice: AyahChoice): Set<AyahKey> {
  const out = new Set<AyahKey>(choice.added);
  for (const k of saved) if (!choice.removed.has(k)) out.add(k);
  return out;
}

/** The choice with these ayahs chosen (`on`) or not. An ayah back as the account has it is no change at all. */
export function setAyahs(saved: ReadonlySet<AyahKey>, choice: AyahChoice, keys: Iterable<AyahKey>, on: boolean): AyahChoice {
  const added = new Set(choice.added);
  const removed = new Set(choice.removed);
  for (const k of keys) {
    if (on) {
      removed.delete(k);
      if (!saved.has(k)) added.add(k);
    } else {
      added.delete(k);
      if (saved.has(k)) removed.add(k);
    }
  }
  return { added, removed };
}

/** As the classic picker toggles: with every one of them chosen, none; otherwise all. */
export function toggleAyahs(saved: ReadonlySet<AyahKey>, choice: AyahChoice, keys: readonly AyahKey[]): AyahChoice {
  if (keys.length === 0) return choice;
  const all = keys.every((k) => isChosen(saved, choice, k));
  return setAyahs(saved, choice, keys, !all);
}

const sameList = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** A surah's ayahs on these pages (its part of a juz or a hizb); every ayah of it when they are its own pages, or none given. */
export function surahAyahsOn(sura: number, pages?: readonly number[]): AyahKey[] {
  if (!pages || sameList(pages, getPagesForSurah(sura))) return surahAyahs(sura);
  return pages.flatMap((p) => ayahsOnPage(p)).filter((k) => suraOf(k) === sura);
}

/** How many of these ayahs are chosen. */
export function countChosen(chosen: ReadonlySet<AyahKey>, keys: readonly AyahKey[]): number {
  let n = 0;
  for (const k of keys) if (chosen.has(k)) n++;
  return n;
}

/** Whether a page has every ayah chosen. */
export function pageChosen(chosen: ReadonlySet<AyahKey>, page: number): boolean {
  const keys = ayahsOnPage(page);
  return keys.length > 0 && keys.every((k) => chosen.has(k));
}

/** Each surah with any ayah chosen, with how many of its ayahs are. */
export function chosenBySurah(chosen: ReadonlySet<AyahKey>): Map<number, number> {
  const out = new Map<number, number>();
  for (const k of chosen) out.set(suraOf(k), (out.get(suraOf(k)) ?? 0) + 1);
  return out;
}

/** What saving the choice changes on the account, in mushaf order. */
export function choiceChanges(choice: AyahChoice): { add: AyahKey[]; remove: AyahKey[] } {
  const sorted = (s: ReadonlySet<AyahKey>) => [...s].sort((a, b) => a - b);
  return { add: sorted(choice.added), remove: sorted(choice.removed) };
}
