// What's memorized, chosen by the ayah, held for a picker (BEGIN-1, BEGIN-9, MEM-13): lib/ayahChoice over the
// account's pages, a surah's toggle, the classic picker's toggles (MemorizationBrowser's ByAyahToggles) and the
// Settings-style editor's (MemorizedEditor's MemorizedToggles), with the pages as they'd be once saved.

import { useCallback, useMemo, useState } from 'react';
import { ayahsOfPages, ayahsOnPage, pageOfAyah, type AyahKey } from '../../lib/ayahKeys';
import {
  NO_CHANGE,
  chosenAyahs,
  chosenBySurah,
  countChosen,
  pageChosen,
  surahAyahsOn,
  toggleAyahs,
  type AyahChoice,
} from '../../lib/ayahChoice';
import { addAyahs, memorizedAyahs, removeAyahs } from '../../lib/memorizedAyahs';
import type { ByAyahToggles } from '../MemorizationBrowser';
import type { MemorizedToggles } from './MemorizedEditor';
import type { UserPage } from '../../types';

export interface AyahChoiceState {
  choice: AyahChoice;
  /** Every ayah chosen. */
  chosen: ReadonlySet<AyahKey>;
  /** Each surah with any ayah chosen, with how many of its ayahs are. */
  bySurah: ReadonlyMap<number, number>;
  /** A surah, whole: ticked when partly or not chosen, unticked when all of it is (as the classic picker's rows). */
  toggleSurah: (sura: number) => void;
  /** The classic picker's toggles, on the same choice. */
  byAyah: ByAyahToggles;
  /** The Settings-style editor's toggles, on the same choice. */
  editorToggles: MemorizedToggles;
  /** The pages that would change on saving ("Save 2 changes"). */
  changedPages: number[];
  /** The pages as they'd be once saved (for the totals above a picker). */
  draftPages: UserPage[];
  /** Back to the account as it is. */
  clear: () => void;
  /** Replaces the choice (setup's starting choice). */
  setChoice: (next: AyahChoice | ((c: AyahChoice) => AyahChoice)) => void;
  /** The account's memorized ayahs, as the choice reads them. */
  saved: ReadonlySet<AyahKey>;
}

export function useAyahChoice(pages: readonly UserPage[]): AyahChoiceState {
  const saved = useMemo(() => new Set(memorizedAyahs(pages)), [pages]);
  const [choice, setChoice] = useState<AyahChoice>(NO_CHANGE);
  const chosen = useMemo(() => chosenAyahs(saved, choice), [saved, choice]);
  const bySurah = useMemo(() => chosenBySurah(chosen), [chosen]);

  const toggle = useCallback((keys: readonly AyahKey[]) => setChoice((c) => toggleAyahs(saved, c, keys)), [saved]);
  const toggleSurah = useCallback((sura: number) => toggle(surahAyahsOn(sura)), [toggle]);

  const byAyah = useMemo<ByAyahToggles>(
    () => ({
      getStatus: (page) => (pageChosen(chosen, page) ? 'memorized' : 'not_memorized'),
      countMemorized: (list) => list.filter((p) => pageChosen(chosen, p)).length,
      togglePage: (page) => toggle(ayahsOnPage(page)),
      toggleScope: (list) => toggle(ayahsOfPages(list)),
      toggleSurah: (sura, list) => toggle(surahAyahsOn(sura, list)),
      surahShare: (sura, list) => {
        const keys = surahAyahsOn(sura, list);
        return { chosen: countChosen(chosen, keys), total: keys.length };
      },
    }),
    [chosen, toggle],
  );
  const editorToggles = byAyah;

  const changedPages = useMemo(
    () => [...new Set([...choice.added, ...choice.removed].map((k) => pageOfAyah(k)))].sort((a, b) => a - b),
    [choice],
  );
  const draftPages = useMemo(() => {
    if (changedPages.length === 0) return pages as UserPage[];
    const off = removeAyahs(pages, choice.removed).pages;
    return addAyahs(off, choice.added, '').pages;
  }, [pages, choice, changedPages]);

  const clear = useCallback(() => setChoice(NO_CHANGE), []);

  return { choice, chosen, bySurah, toggleSurah, byAyah, editorToggles, changedPages, draftPages, clear, setChoice, saved };
}
