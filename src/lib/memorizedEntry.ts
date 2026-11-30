// Editing a day's Memorized entry (MEM-15): what an edit does to the entry, and to what is memorized. Pure; the sheet, the
// outbox's overlay and the server's write all go through here, so the day shows what the server ends up with.

import { ayahsOnPage, pageOfAyah, sortedAyahs, type AyahKey } from './ayahKeys';
import { addAyahs, ayahsOfItem, memorizedAyahsOnPage, pagesAfterDeletingItem, removeAyahs, type AyahChange, type MemorizationItemLike } from './memorizedAyahs';
import type { UserPage } from '../types';

/** What an entry holds. */
export interface EntryContent {
  pages: readonly number[];
  verses?: readonly number[] | null;
}

/** An edit: the ayahs that join the entry and those that leave it. */
export interface EntryEdit {
  add: readonly AyahKey[];
  remove: readonly AyahKey[];
}

/** As many ayahs as an item's `verses` may hold (firestore.rules, isValidMemorizationItem). */
export const ENTRY_AYAHS_MAX = 2000;

const pagesOf = (ayahs: readonly AyahKey[]) => [...new Set(ayahs.map((k) => pageOfAyah(k)))].sort((a, b) => a - b);

/**
 * The entry after an edit; null when nothing is left of it. The same edit again changes nothing, and what another phone
 * added to the entry meanwhile stays: an edit says what joins and what leaves, never the whole entry.
 */
export function entryAfterEdit(entry: EntryContent | null, edit: EntryEdit): { pages: number[]; verses?: number[] } | null {
  const had = entry ? ayahsOfItem(entry) : [];
  const drop = new Set(edit.remove);
  const hasAlready = new Set(had);
  // Only its minutes change: it stays as it is written.
  if (entry && edit.add.every((k) => hasAlready.has(k)) && !had.some((k) => drop.has(k))) {
    return { pages: [...entry.pages], ...(entry.verses && entry.verses.length > 0 ? { verses: [...entry.verses] } : {}) };
  }
  const now = sortedAyahs([...had.filter((k) => !drop.has(k)), ...edit.add]);
  if (now.length === 0) return null;
  const pages = pagesOf(now);
  const mine = new Set(now);
  const partly = pages.filter((p) => ayahsOnPage(p).some((k) => !mine.has(k)));
  const byAyah = partly.length > 0 || (entry?.verses?.length ?? 0) > 0;
  if (!byAyah) return { pages };
  if (now.length <= ENTRY_AYAHS_MAX) return { pages, verses: now };
  // More than an item may list: its whole pages by their number, the ayahs of the rest (ayahsOfItem reads both).
  const listed = new Set(partly);
  return { pages, verses: now.filter((k) => listed.has(pageOfAyah(k))) };
}

export interface EntryEditPlan extends AyahChange<UserPage> {
  add: AyahKey[];
  remove: AyahKey[];
}

/**
 * What saving `next` as the entry's ayahs does: what joins and leaves the entry, and the pages after it. An ayah that joins
 * becomes memorized, dated `memorizedOn` on a page that had none. One that leaves goes as deleting the entry would take it
 * (ACT-7): kept when another entry (`others`) holds it, or its page was memorized before any entry that holds it.
 */
export function planEntryEdit(
  pages: readonly UserPage[],
  entry: MemorizationItemLike,
  others: readonly MemorizationItemLike[],
  next: Iterable<AyahKey>,
  memorizedOn: string,
): EntryEditPlan {
  const had = ayahsOfItem(entry);
  const hadSet = new Set(had);
  const wanted = sortedAyahs(next);
  const wantedSet = new Set(wanted);
  const add = wanted.filter((k) => !hadSet.has(k));
  const remove = had.filter((k) => !wantedSet.has(k));
  const off =
    remove.length > 0
      ? pagesAfterDeletingItem(pages as UserPage[], { day: entry.day, pages: pagesOf(remove), verses: remove }, others)
      : { pages: [...pages], changed: [] as number[] };
  const on = add.length > 0 ? addAyahs(off.pages, add, memorizedOn) : { pages: off.pages, changed: [] as number[] };
  return { add, remove, pages: on.pages, changed: [...new Set([...off.changed, ...on.changed])].sort((a, b) => a - b) };
}

/**
 * `pages` with an edit undone: those it changed, from `before` to `after`, are as memorized as they were. The rest of a page
 * (its rating, its revisions) stays, and so does an ayah that has joined or left it since: only the edit's own go back.
 */
export function pagesPutBack(pages: readonly UserPage[], before: readonly UserPage[], after: readonly UserPage[]): UserPage[] {
  const was = new Map(before.map((p) => [p.pageNumber, p] as const));
  const then = new Map(after.map((p) => [p.pageNumber, p] as const));
  return pages.map((p) => {
    const old = was.get(p.pageNumber);
    const edited = then.get(p.pageNumber);
    if (!old || !edited) return p;
    const [had, made, now] = [old, edited, p].map((x) => memorizedAyahsOnPage(x));
    if (now.length === made.length && now.every((k, i) => k === made[i])) {
      return { ...p, status: old.status, verses: old.verses ?? null, dateMemorized: old.dateMemorized };
    }
    const without = removeAyahs([p], made.filter((k) => !had.includes(k))).pages;
    return addAyahs(without, had.filter((k) => !made.includes(k)), old.dateMemorized ?? edited.dateMemorized ?? '').pages[0];
  });
}
