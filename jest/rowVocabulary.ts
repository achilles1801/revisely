// Every word an Activity row can write (BEHAVIOUR.md ACT-37), in a language, so the tests that measure rows never meet one they
// haven't measured. Not from samples: «الأجزاء» (a run of pages across two juz) was in no listed case, and a random seed found it
// in CI (Nov 30 2026). It is the rows' own strings, whole (every key and plural form of the namespaces their code uses, which
// rowVocabulary.test checks against that code), every surah's name, the months, the hours, and the digits and marks around them.

import { ar } from '../src/i18n/ar';
import { en } from '../src/i18n/en';
import { formatDate, formatNumber, formatPercentage } from '../src/i18n';
import { hourRange } from '../src/lib/insightsView';
import { surahName } from '../src/lib/passages';
import { arabicPieces } from './arabicWidth';

/** The code that writes the rows: each key it names is under one of ROW_STRINGS. */
export const ROW_SOURCES = [
  'src/lib/activityRowValues.ts',
  'src/lib/insightsGaps.ts',
  'src/lib/insightsView.ts',
  'src/lib/insightsRange.ts',
  'src/lib/passages.ts',
  'src/lib/reciteInsights/describe.ts',
  'src/lib/reciteLive/score.ts',
  'src/components/ramadan/RamadanRow.tsx',
  // The names, and what the rows' sections pass them.
  'src/lib/e2e/activityRowCases.ts',
];
/** Where the rows' strings are (each whole, all that is under it). */
export const ROW_STRINGS = ['activity.insights', 'activity.oneTab', 'activity.recitation', 'activity.unit', 'insights.gaps', 'lib.insights', 'lib.passages', 'reciteInsights', 'reciteLive', 'ramadan.row'];

type Tree = { readonly [key: string]: string | Tree };
const at = (tree: Tree, path: string): string | Tree | undefined => path.split('.').reduce<string | Tree | undefined>((t, k) => (t && typeof t !== 'string' ? t[k] : undefined), tree);
const texts = (x: string | Tree | undefined): string[] => (x === undefined ? [] : typeof x === 'string' ? [x] : Object.values(x).flatMap(texts));

/** The rows' strings in a language. A key Arabic doesn't have shows in English, so English's stand with Arabic's. */
const templates = (language: 'en' | 'ar'): string[] => ROW_STRINGS.flatMap((ns) => [...(language === 'ar' ? texts(at(ar as unknown as Tree, ns)) : []), ...(language === 'en' ? texts(at(en as unknown as Tree, ns)) : [])]);

/** What the rows put in the strings: surahs, dates, hours, numbers. In the language of the moment (i18n.changeLanguage). */
const values = (): string[] => [
  ...Array.from({ length: 114 }, (_, i) => surahName(i + 1)),
  ...Array.from({ length: 12 }, (_, m) => formatDate(new Date(2026, m, 28), { day: 'numeric', month: 'long' })),
  ...Array.from({ length: 12 }, (_, m) => formatDate(new Date(2026, m, 28), { day: 'numeric', month: 'short' })),
  ...Array.from({ length: 24 }, (_, h) => hourRange(h, (h + 1) % 24)),
  ...Array.from({ length: 10 }, (_, d) => formatNumber(d)),
  formatNumber(1234.5, { useGrouping: true, minimumFractionDigits: 1 }),
  formatPercentage(98.7),
  '0123456789+−–-·.,:%<()',
  '\u00a0\u2011\u202f ',
];

/** The pieces a text is measured in, its placeholders apart (what goes in them is in `values`). */
const parts = (template: string): string[] => template.split(/\{\{[^}]*\}\}/);

/** Every piece any row can write in Arabic, as jest/arabicWidth measures them. Call it with the app in Arabic. */
export function arabicRowPieces(): Set<string> {
  const pieces = new Set<string>();
  const add = (text: string) => arabicPieces(text).forEach((p) => pieces.add(p));
  const strings = templates('ar');
  for (const s of strings) parts(s).forEach(add);
  for (const v of values()) add(v);
  // "و" is written against the word after it («البقرة والأجزاء»): each word a place can start with, joined to it.
  if (strings.some(joins)) for (const text of [...texts(at(ar as unknown as Tree, 'lib.passages')).flatMap(parts), ...values()]) for (const p of arabicPieces(text)) pieces.add(/^[ء-ي]/.test(p) ? `و${p}` : p);
  return pieces;
}

/** A string that writes a letter against what goes in it: the two join into one piece. */
export const joins = (template: string): boolean => /[ء-ي]\{\{|\}\}[ء-ي]/.test(template);
/** Those strings, in Arabic; rowVocabulary.test holds that «و» is the only letter that does. */
export const joiningTemplates = (): string[] => templates('ar').filter(joins);

/** Every character any row can write in English, as jest/textWidth measures them. Call it with the app in English. */
export function englishRowCharacters(): Set<string> {
  return new Set([...templates('en').flatMap(parts), ...values()].flatMap((s) => [...s]));
}
