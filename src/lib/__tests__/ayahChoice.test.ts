// A beginner's choice in setup, by the ayah (BEHAVIOUR.md BEGIN-1, BEGIN-9): the short list and the classic picker change
// one choice, kept as what changes on the account.
import { ayahKey, ayahsOnPage } from '../ayahKeys';
import {
  NO_CHANGE,
  chosenAyahs,
  chosenBySurah,
  choiceChanges,
  countChosen,
  isChosen,
  pageChosen,
  setAyahs,
  surahAyahsOn,
  toggleAyahs,
} from '../ayahChoice';
import { surahAyahs } from '../beginner/surahs';
import { getSurahsInJuz } from '../quranData';

const none = new Set<number>();

describe('[BEGIN-9] one choice by the ayah, whichever list changes it', () => {
  it('An-Nas ticked is An-Nas’s six ayahs, never its page’s other surahs', () => {
    const c = toggleAyahs(none, NO_CHANGE, surahAyahsOn(114));
    const chosen = chosenAyahs(none, c);
    expect([...chosen].sort()).toEqual([1, 2, 3, 4, 5, 6].map((a) => ayahKey(114, a)));
    expect(countChosen(chosen, surahAyahs(112))).toBe(0);
    expect(pageChosen(chosen, 604)).toBe(false);
    expect(chosenBySurah(chosen)).toEqual(new Map([[114, 6]]));
  });

  it('a surah partly chosen is chosen whole by a toggle, and a whole one cleared', () => {
    const half = setAyahs(none, NO_CHANGE, surahAyahs(1).slice(0, 3), true);
    const whole = toggleAyahs(none, half, surahAyahs(1));
    expect(countChosen(chosenAyahs(none, whole), surahAyahs(1))).toBe(7);
    expect(chosenAyahs(none, toggleAyahs(none, whole, surahAyahs(1))).size).toBe(0);
  });

  it('kept as changes: what the account knows stays until taken off, and back as it was is no change', () => {
    const saved = new Set(surahAyahs(112));
    expect(isChosen(saved, NO_CHANGE, ayahKey(112, 1))).toBe(true);
    const off = toggleAyahs(saved, NO_CHANGE, surahAyahs(112));
    expect(choiceChanges(off)).toEqual({ add: [], remove: surahAyahs(112) });
    const back = toggleAyahs(saved, off, surahAyahs(112));
    expect(choiceChanges(back)).toEqual({ add: [], remove: [] });
    // Al-Mulk added, An-Nas added then taken off again: only Al-Mulk is saved.
    let c = toggleAyahs(saved, NO_CHANGE, surahAyahs(67));
    c = toggleAyahs(saved, c, surahAyahs(114));
    c = toggleAyahs(saved, c, surahAyahs(114));
    expect(choiceChanges(c)).toEqual({ add: surahAyahs(67), remove: [] });
  });

  it('a surah within a juz is its ayahs in that juz; on its own pages, all of it', () => {
    const baqarah = getSurahsInJuz(1).find((s) => s.number === 2)!;
    const inJuz1 = surahAyahsOn(2, baqarah.pagesInJuz);
    expect([inJuz1[0], inJuz1[inJuz1.length - 1]]).toEqual([ayahKey(2, 1), ayahKey(2, 141)]);
    expect(surahAyahsOn(67)).toHaveLength(30);
    expect(surahAyahsOn(1, [1])).toHaveLength(7);
  });

  it('a page is chosen once every ayah on it is', () => {
    const chosen = chosenAyahs(none, setAyahs(none, NO_CHANGE, ayahsOnPage(603), true));
    expect([pageChosen(chosen, 603), pageChosen(chosen, 604)]).toEqual([true, false]);
    expect(chosenBySurah(chosen)).toEqual(new Map([[109, 6], [110, 3], [111, 5]]));
  });

  it('nothing to toggle is no change', () => {
    expect(toggleAyahs(none, NO_CHANGE, [])).toBe(NO_CHANGE);
  });
});
