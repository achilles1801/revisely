// A beginner's choice in setup, held for the screen (BEGIN-1, BEGIN-9): lib/beginner/choice over the account's pages, the
// short list's toggle, and the classic picker's toggles by the ayah (MemorizationBrowser's ByAyahToggles).

import { useCallback, useMemo, useState } from 'react';
import { ayahsOfPages, ayahsOnPage, type AyahKey } from '../../lib/ayahKeys';
import {
  NO_CHANGE,
  chosenAyahs,
  chosenBySurah,
  countChosen,
  pageChosen,
  surahAyahsOn,
  toggleAyahs,
  type AyahChoice,
} from '../../lib/beginner/choice';
import { memorizedAyahs } from '../../lib/memorizedAyahs';
import type { ByAyahToggles } from '../MemorizationBrowser';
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

  return { choice, chosen, bySurah, toggleSurah, byAyah };
}
