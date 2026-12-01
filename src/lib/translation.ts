// Verse text for the verse sheet: the Arabic (Uthmani) and a chosen translation.
//
// The Arabic is the app's own (WORD-5, lib/recite/ayahText): the words it has for search, Recite, Home and Learn, checked against
// Tanzil's text and the printed page, with the mushaf's pause marks and signs. It is on the phone with the app, so nothing is
// asked of anyone for it and it can't fail for want of a connection. Until Nov 30 2026 it was a copy served by alquran.cloud,
// which wrote a letter the page doesn't have in 12:39 and 12:41, and 303 more ayat in an older spelling. What phones kept of
// that copy is read by nothing (removeOldArabicText). Tanzil's terms ask that the source be named with a link to tanzil.net
// (ARABIC_CREDIT, under every verse in the sheet) and that its notice stay with the text (TANZIL_NOTICE).
//
// Translations are listed in TRANSLATIONS, each with the credit its licence
// requires (shown with the text and in the picker):
// - Saheeh International comes from QuranEnc.com (lib/saheeh), whose terms let
//   it be downloaded and kept: it is kept on the phone as read, and whole with
//   the offline mushaf. Its credit names the version shown (creditLine).
// - The Clear Quran® (Dr. Mustafa Khattab) comes from The Clear Quran API
//   through our worker (lib/clearQuran), is kept on the phone only as read (the
//   owner's decision of Oct 27 2026), never the whole of it: its terms don't
//   allow more. Offline, a verse not read before can't be shown, and the sheet
//   says so (pointing to Saheeh International when that is on the phone).
// - Every other translation in QuranEnc's list (src/data/quranencCatalogue.json, lib/quranenc), on
//   the same terms as Saheeh International: kept as read, downloadable whole, credited with QuranEnc's
//   own description, QuranEnc.com and the version shown. Offered to every account (offeredTranslations).
// One that is not `available` is shown in the picker as unavailable.

import { Directory, Paths } from 'expo-file-system';
import { logger } from './logger';
import { getClearQuranVerse, peekClearQuranVerse, prefetchClearQuran, prefetchClearQuranAround } from './clearQuran';
import {
  getSaheehVerse,
  hasSaheehSura,
  peekSaheehVerse,
  prefetchSaheeh,
  SAHEEH_BYTES,
  SAHEEH_KEY,
  SAHEEH_PAGE_URL,
} from './saheeh';
import { QURANENC_CATALOGUE, QuranEncEntry, quranEncPageUrl, quranEncStore, QuranEncVerse } from './quranenc';
import { ayahText } from './recite/ayahText';
import { getQuranWords, loadQuranWords } from './recite/quranWords';
import { languageName } from './translationLanguages';
import { nextVerse, previousVerse, VerseKey } from './verses';
import { t } from '../i18n';

export interface TranslationInfo {
  id: string;
  name: string;
  author: string;
  /** Its language's English name. */
  language: string;
  /** Its language's ISO code, as QuranEnc gives it ("ur"). */
  languageCode: string;
  /** Right to left (Urdu, Persian, Kurdish, Pashto, Uyghur, N'Ko) or left to right. */
  direction: 'ltr' | 'rtl';
  /** Where its text comes from: QuranEnc.com (lib/quranenc, lib/saheeh) or lib/clearQuran. */
  source: 'quranenc' | 'clearquran';
  /** QuranEnc's key, for its translations. */
  key?: string;
  /** About how many bytes the whole translation takes on the phone (QuranEnc's). */
  bytes?: number;
  available: boolean;
  /** Required attribution, shown with the text and in the picker. */
  credit: Credit;
}

export interface Credit {
  text: string;
  linkLabel: string;
  url: string;
}

export const CLEAR_QURAN_ID = 'en.khattab';

// i18n-ignore-start (licensed names and credits, shown exactly as their publishers ask, in every language)
export const TRANSLATIONS: TranslationInfo[] = [
  {
    id: 'en.sahih',
    name: 'Saheeh International',
    author: 'Noor International Center',
    language: 'English',
    languageCode: 'en',
    direction: 'ltr',
    source: 'quranenc',
    key: SAHEEH_KEY,
    bytes: SAHEEH_BYTES,
    available: true,
    // QuranEnc's terms: the publisher, the source and the version (creditLine).
    credit: {
      text: 'Saheeh International, issued by Noor International Center',
      linkLabel: 'QuranEnc.com',
      url: SAHEEH_PAGE_URL,
    },
  },
  {
    id: CLEAR_QURAN_ID,
    name: 'The Clear Quran®',
    author: 'Dr. Mustafa Khattab',
    language: 'English',
    languageCode: 'en',
    direction: 'ltr',
    source: 'clearquran',
    available: true,
    credit: {
      text: 'The Clear Quran® by Dr. Mustafa Khattab',
      linkLabel: 'theclearquran.org',
      url: 'https://theclearquran.org',
    },
  },
];
// i18n-ignore-end

export const DEFAULT_TRANSLATION_ID = 'en.sahih';

/** A QuranEnc translation's id in the app (the user doc's translationId): "qe." and QuranEnc's key. */
export function quranEncTranslationId(key: string): string {
  return `qe.${key}`;
}

/**
 * The translator or publisher, from QuranEnc's title: "Urdu Translation - Muhammad Junagarhi" is
 * "Muhammad Junagarhi"; a variety in the language part stays ("Spanish Translation (Latin
 * American) - issued by Noor International" is "Noor International (Latin American)").
 */
export function translatorName(title: string): string {
  const parts = title.split(' - ');
  if (parts.length < 2) return title.trim();
  const variety = /\(([^)]+)\)/.exec(parts[0])?.[1];
  const name = parts.slice(1).join(' - ').trim().replace(/^issued by\s+/i, '');
  return variety ? `${name} (${variety})` : name;
}

function fromCatalogue(e: QuranEncEntry): TranslationInfo {
  // QuranEnc's own words for who translated and issued it: the credit its terms ask for.
  const credit = e.description || e.title;
  return {
    id: quranEncTranslationId(e.key),
    name: translatorName(e.title),
    author: credit,
    language: languageName(e.lang).name,
    languageCode: e.lang,
    direction: e.dir,
    source: 'quranenc',
    key: e.key,
    bytes: e.bytes,
    available: true,
    credit: { text: credit, linkLabel: 'QuranEnc.com', url: quranEncPageUrl(e.key) },
  };
}

/** QuranEnc's other translations (Saheeh International is in TRANSLATIONS). */
export const QURANENC_TRANSLATIONS: TranslationInfo[] = QURANENC_CATALOGUE.filter((e) => e.key !== SAHEEH_KEY).map(
  fromCatalogue,
);

/** Every translation the app knows. */
export const ALL_TRANSLATIONS: TranslationInfo[] = [...TRANSLATIONS, ...QURANENC_TRANSLATIONS];

/**
 * What the picker offers: every translation for an account (lib/translationsOffered: every account since
 * the November 2026 release), else Saheeh International and The Clear Quran®.
 */
export function offeredTranslations(every: boolean): TranslationInfo[] {
  return every ? ALL_TRANSLATIONS : TRANSLATIONS;
}

/** Can be chosen. */
export function isTranslationAvailable(t: TranslationInfo): boolean {
  return t.available;
}

/** Shown in the picker: "The Clear Quran® — Dr. Mustafa Khattab". */
export function pickerTitle(t: TranslationInfo): string {
  return `${t.name} — ${t.author}`;
}

/** The credit under a verse: with the version of the text shown, when it has one. */
export function creditLine(t: TranslationInfo, version?: string): string {
  return version ? `${t.credit.text} · v${version}` : t.credit.text;
}

/** The Arabic's source, as Tanzil's terms ask: named, with a link to tanzil.net. */
export const ARABIC_CREDIT: Credit = {
  get text() {
    return t('verse.arabicCredit');
  },
  linkLabel: 'tanzil.net',
  url: 'https://tanzil.net',
};

/** Tanzil's notice (tanzil.net/docs/text_license), kept with the app's copy of its text. */
// i18n-ignore-start (Tanzil's notice, word for word as its terms ask)
export const TANZIL_NOTICE = [
  'Tanzil Quran Text',
  'Copyright (C) 2007-2021 Tanzil Project',
  'License: Creative Commons Attribution 3.0',
  '',
  'This copy of the Quran text is carefully produced, highly verified and continuously monitored by a group of specialists in Tanzil Project.',
  '',
  'TERMS OF USE:',
  '- Permission is granted to copy and distribute verbatim copies of this text, but CHANGING IT IS NOT ALLOWED.',
  '- This Quran text can be used in any website or application, provided that its source (Tanzil Project) is clearly indicated, and a link is made to tanzil.net to enable users to keep track of changes.',
  '- This copyright notice shall be included in all verbatim copies of the text, and shall be reproduced appropriately in all files derived from or containing substantial portion of this text.',
  '',
  'Please check updates at: http://tanzil.net/updates/',
].join('\n');
// i18n-ignore-end

/** The translation to use for a saved choice, falling back to the default. */
export function resolveTranslation(id: string | null | undefined): TranslationInfo {
  const chosen = ALL_TRANSLATIONS.find((t) => t.id === id && isTranslationAvailable(t));
  return chosen ?? (TRANSLATIONS.find((t) => t.id === DEFAULT_TRANSLATION_ID) as TranslationInfo);
}

/**
 * Deletes what phones kept of the Arabic the sheet showed until Nov 30 2026 (Settings → Offline mushaf → Remove): the whole
 * text downloaded with the mushaf, and the pages read. Nothing reads them any more.
 */
export function removeOldArabicText(): void {
  for (const dir of [() => new Directory(Paths.document, 'quran-text'), () => new Directory(Paths.cache, 'translation', 'quran-uthmani')]) {
    try {
      const d = dir();
      if (d.exists) d.delete();
    } catch (err) {
      logger.warn('Could not remove the old Arabic text', err);
    }
  }
}

export interface VerseText {
  sura: number;
  ayah: number;
  arabic: string;
  translation: string;
  translationName: string;
  /** A QuranEnc translation: its footnotes ("[n] …" lines, as given) and the version shown. */
  footnotes?: string;
  version?: string;
}

function compose(
  t: TranslationInfo,
  sura: number,
  ayah: number,
  arabic: string,
  translation: string,
  extra?: { footnotes: string; version: string },
): VerseText {
  return {
    sura,
    ayah,
    arabic,
    translation,
    translationName: t.name,
    ...(extra ? { footnotes: extra.footnotes, version: extra.version } : {}),
  };
}

/** The Arabic and the chosen translation of one verse. */
export async function getVerseText(sura: number, ayah: number, translationId?: string | null): Promise<VerseText> {
  const t = resolveTranslation(translationId);
  if (t.id === CLEAR_QURAN_ID) {
    // Its own source; if it fails, the sheet says so (never another translation).
    const [arabic, text] = await Promise.all([
      getArabicVerse(sura, ayah),
      getClearQuranVerse(sura, ayah),
    ]);
    return compose(t, sura, ayah, arabic, text);
  }
  const [arabic, verse] = await Promise.all([
    getArabicVerse(sura, ayah),
    quranEncVerse(t, sura, ayah),
  ]);
  return compose(t, sura, ayah, arabic, verse.text, verse);
}

/** A verse in the chosen translation alone (no Arabic): its text exactly as given, its footnotes and version. */
export interface VerseTranslation {
  translation: TranslationInfo;
  text: string;
  footnotes?: string;
  version?: string;
}

/** One verse's translation, without its Arabic (search results show the Arabic from the word data on the phone). */
export async function getVerseTranslation(sura: number, ayah: number, translationId?: string | null): Promise<VerseTranslation> {
  const t = resolveTranslation(translationId);
  if (t.id === CLEAR_QURAN_ID) return { translation: t, text: await getClearQuranVerse(sura, ayah) };
  const verse = await quranEncVerse(t, sura, ayah);
  return { translation: t, text: verse.text, footnotes: verse.footnotes, version: verse.version };
}

/** What getVerseTranslation would give, if it is already in memory; else null. */
export function peekVerseTranslation(sura: number, ayah: number, translationId?: string | null): VerseTranslation | null {
  const t = resolveTranslation(translationId);
  if (t.id === CLEAR_QURAN_ID) {
    const text = peekClearQuranVerse(sura, ayah);
    return text === undefined ? null : { translation: t, text };
  }
  const verse = peekQuranEncVerse(t, sura, ayah);
  return verse ? { translation: t, text: verse.text, footnotes: verse.footnotes, version: verse.version } : null;
}

/** A QuranEnc translation's verse: Saheeh International through lib/saheeh, the others from their store. */
function quranEncVerse(t: TranslationInfo, sura: number, ayah: number): Promise<QuranEncVerse> {
  if (t.id === DEFAULT_TRANSLATION_ID) return getSaheehVerse(sura, ayah);
  const store = t.key ? quranEncStore(t.key) : undefined;
  if (!store) return Promise.reject(new Error(`No source for ${t.id}`));
  return store.getVerse(sura, ayah);
}

function peekQuranEncVerse(t: TranslationInfo, sura: number, ayah: number): QuranEncVerse | null {
  if (t.id === DEFAULT_TRANSLATION_ID) return peekSaheehVerse(sura, ayah);
  return (t.key ? quranEncStore(t.key) : undefined)?.peekVerse(sura, ayah) ?? null;
}

/** This verse's sura of a QuranEnc translation is on the phone (or in memory): it shows offline. */
export function hasTranslationSura(t: TranslationInfo, sura: number): boolean {
  if (t.id === DEFAULT_TRANSLATION_ID) return hasSaheehSura(sura);
  if (t.source !== 'quranenc' || !t.key) return false;
  return quranEncStore(t.key)?.hasSura(sura) ?? false;
}

/**
 * Offline, a translation the user can read this sura in instead (TRANS-7): one in the same language
 * first, then Saheeh International, then any other they are offered; null if none is on the phone.
 */
export function fallbackTranslation(
  current: TranslationInfo,
  sura: number,
  offered: TranslationInfo[],
  has: (t: TranslationInfo, sura: number) => boolean = hasTranslationSura,
): TranslationInfo | null {
  const others = offered.filter((t) => t.id !== current.id && t.source === 'quranenc');
  const sameLanguage = others.filter((t) => t.languageCode === current.languageCode && t.id !== DEFAULT_TRANSLATION_ID);
  const saheeh = others.filter((t) => t.id === DEFAULT_TRANSLATION_ID);
  const rest = others.filter((t) => !sameLanguage.includes(t) && !saheeh.includes(t));
  return [...sameLanguage, ...saheeh, ...rest].find((t) => has(t, sura)) ?? null;
}

/** How a translation is named where its language isn't said around it: "Rachid Maach (French)". */
export function nameWithLanguage(t: TranslationInfo): string {
  return TRANSLATIONS.includes(t) ? t.name : `${t.name} (${t.language})`;
}

/** A verse's Arabic, exactly as the verse sheet shows it: the app's own words (WORD-5). */
export async function getArabicVerse(sura: number, ayah: number): Promise<string> {
  return ayahText(await loadQuranWords(), sura, ayah);
}

/** What getVerseText would give, if everything it needs is already in memory; else null. */
export function peekVerseText(sura: number, ayah: number, translationId?: string | null): VerseText | null {
  const t = resolveTranslation(translationId);
  const words = getQuranWords();
  if (!words) return null;
  const arabic = ayahText(words, sura, ayah);
  if (t.id === CLEAR_QURAN_ID) {
    const text = peekClearQuranVerse(sura, ayah);
    return text === undefined ? null : compose(t, sura, ayah, arabic, text);
  }
  const verse = peekQuranEncVerse(t, sura, ayah);
  return verse ? compose(t, sura, ayah, arabic, verse.text, verse) : null;
}

/** Starts loading a verse's Arabic and translation (a press and hold on it). Never fails. */
export function prefetchVerseText(sura: number, ayah: number, translationId?: string | null): void {
  const t = resolveTranslation(translationId);
  loadQuranWords().catch(() => undefined);
  if (t.id === CLEAR_QURAN_ID) prefetchClearQuran(sura, ayah);
  else if (t.id === DEFAULT_TRANSLATION_ID) prefetchSaheeh(sura);
  else if (t.key) quranEncStore(t.key)?.prefetch(sura);
}

/**
 * The verses before and after `v`, loaded while it is shown, so previous / next
 * shows at once. The Clear Quran looks two verses ahead (its next block takes
 * seconds); QuranEnc's translations come by sura, so one verse is enough.
 */
export function prefetchVerseNeighbours(v: VerseKey, translationId?: string | null): void {
  for (const n of [nextVerse(v), previousVerse(v)]) {
    if (n) prefetchVerseText(n.sura, n.ayah, translationId);
  }
  if (resolveTranslation(translationId).id === CLEAR_QURAN_ID) prefetchClearQuranAround(v, 2);
}
