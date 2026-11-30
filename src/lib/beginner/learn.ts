// Learning a surah on the beginner path (BEGIN-7): one ayah at a time, heard from Al-Husary's Mu'allim recitation (a
// teacher's pace, made for repeating after), slowly and three times, the way the short surahs are taught by ear. The
// recitation is the app's one player (lib/recitation), set for Learn while it plays and given back as it was after.

import type { TextSegment } from '../clearQuran';
import type { RecitationOptions } from '../recitation';
import { loadQuranWords } from '../recite/quranWords';
import { pauseAfter } from '../reciteLive/phrase';
import { saheehFootnotes, saheehSegments, type SaheehVerse } from '../saheeh';
import { creditLine, DEFAULT_TRANSLATION_ID, resolveTranslation } from '../translation';
import { arabicDigits } from '../verseShare';

export type LearnStep = 'listen' | 'repeat' | 'recall';

export const LEARN_STEPS: readonly LearnStep[] = ['listen', 'repeat', 'recall'];

/** Al-Husary, Mu'allim: a teacher's recitation with a pause to repeat. */
export const LEARN_VOICE = 'husary:muallim';
export const LEARN_SPEED = 0.75;
export const LEARN_PLAYS = 3;

/** How an ayah plays at each step: Listen three times through; Repeat three times with a pause as long as it after each. */
export function learnOptions(step: LearnStep): RecitationOptions {
  return { speed: LEARN_SPEED, repeat: LEARN_PLAYS, pauseFactor: step === 'repeat' ? 1 : 0 };
}

/**
 * A surah's ayahs in the mushaf's script, from the app's own Qur'an text (src/data/quranWords.dat, on the phone), which keeps
 * no pause marks: each mark the mushaf prints inside an ayah comes from src/data/quranWaqf.json, after its word and held to
 * it by a no-break space, as Home's ayah has them (HOME-7; 19 on the path). Draw them with home/feed/AyahArabic: a mark
 * reaches above the line Amiri's words need.
 */
export async function surahText(sura: number, ayahs: number): Promise<string[]> {
  const words = await loadQuranWords();
  return Array.from({ length: ayahs }, (_, i) => {
    const [start, end] = words.verseRange(sura, i + 1);
    const out: string[] = [];
    for (let w = start; w < end; w++) {
      const mark = pauseAfter(w);
      out.push(mark ? `${words.uthmani(w)}\u00a0${mark}` : words.uthmani(w));
    }
    return out.join(' ');
  });
}

/** An ayah's words alone, as VoiceOver and TalkBack are given them: a pause mark is for the eye. */
export const withoutPauseMarks = (ayah: string): string => ayah.replace(/\u00a0[\u06D6-\u06DC]/g, '');

/** An ayah's number as it ends the ayah, in the mushaf's ornate brackets (in verseEndMark's order): "﴿٥﴾". */
export const ayahMark = (ayah: number): string => `\uFD3F${arabicDigits(ayah)}\uFD3E`;

/** An ayah's meaning as a beginner's screens show it (BEGIN-4, BEGIN-7): the text with its footnote numbers raised, and the footnotes. */
export interface Meaning {
  /** QuranEnc's version of the text, which its terms ask to be named with it (TRANS-2). */
  version: string;
  segments: TextSegment[];
  footnotes: { mark: string; text: string }[];
}

/**
 * Saheeh International's verse as shown, every one: its text exactly as given, a "[n]" marker that has its footnote
 * raised, and its footnotes (QuranEnc's terms: nothing cut). Null only with no verse or no text. (Before: a verse with a
 * footnote was left out, so Al-Fatihah's first, second and fourth ayahs, and 161 of the path's 571, had none.)
 */
export function meaningOf(verse: SaheehVerse | null | undefined): Meaning | null {
  const text = verse?.text.trim();
  if (!verse || !text) return null;
  const footnotes = verse.footnotes ?? '';
  return { version: verse.version, segments: saheehSegments(text, footnotes), footnotes: footnotes.trim() ? saheehFootnotes(footnotes) : [] };
}

/** The meaning as one line of text (VoiceOver, tests): the footnote numbers raised in place. */
export const meaningText = (m: Meaning): string => m.segments.map((s) => ('footnote' in s ? s.footnote : s.text)).join('');

/** Saheeh International's credit, as under the reader's (TRANS-2): who issued it and the version of the text shown. */
export const meaningCredit = (m: Meaning): string => creditLine(resolveTranslation(DEFAULT_TRANSLATION_ID), m.version);
/** Where it is from: QuranEnc.com, and its page there. */
export const meaningSource = (): { label: string; url: string } => {
  const { linkLabel, url } = resolveTranslation(DEFAULT_TRANSLATION_ID).credit;
  return { label: linkLabel, url };
};
