// Every word an Activity row or the panel over them can write (BEHAVIOUR.md ACT-37, ACT-45), in a language, so the tests that
// measure them never meet one they haven't measured. Not from samples: «الأجزاء» (a run of pages across two juz) was in no listed case, and a random seed found it
// in CI (Nov 30 2026). It is the rows' own strings, whole (every key and plural form of the namespaces their code uses, which
// rowVocabulary.test checks against that code), every surah's name, the months, the hours, and the digits and marks around them.

import { ar } from '../src/i18n/ar';
import { en } from '../src/i18n/en';
import { dayMonth, formatDate, formatNumber, formatPercentage, weekdayName } from '../src/i18n';
import { hourRange } from '../src/lib/insightsView';
import { surahName } from '../src/lib/passages';
import { arabicPieces } from './arabicWidth';

/** The code that writes the rows: each key it names is under one of ROW_STRINGS. */
export const ROW_SOURCES = [
  'src/lib/activityRowValues.ts',
  'src/lib/insightsView.ts',
  'src/lib/passages.ts',
  'src/lib/reciteLive/score.ts',
  'src/components/ramadan/RamadanRow.tsx',
  // The names, and what the rows' sections pass them.
  'src/lib/e2e/activityRowCases.ts',
  // The panel's lines and facts (ACT-45).
  'src/lib/weekPanel.ts',
  'src/components/activity/dayFacts.ts',
];
/** Where their strings are: each a namespace, whole, or one key with its plural forms. */
export const ROW_STRINGS = [
  'common.pages',
  'common.nOfTotal',
  'lib.today.startsAt',
  'lib.today.juz',
  'lib.today.juzRange',
  'lib.activity.minutes',
  'lib.activity.hours',
  'lib.activity.hoursMinutes',
  'activity.day.takes',
  'activity.day.spotTest',
  'activity.day.spotTests',
  'activity.day.spotStopped',
  'ramadan.hijri',
  'activity.calendar.entryNothing',
  'activity.calendar.summaryMemorized',
  // A day's memorized amount in its short line (dayFacts' memorizedWords).
  'activity.memorizing.goal.ayahs',
  'activity.memorizing.goal.pages',
  'common.today',
  'activity.insights', 'activity.oneTab', 'activity.recitation', 'activity.unit', 'insights.gaps', 'lib.insights', 'lib.passages', 'reciteInsights', 'reciteLive', 'ramadan.row'];

type Tree = { readonly [key: string]: string | Tree };
const at = (tree: Tree, path: string): string | Tree | undefined => path.split('.').reduce<string | Tree | undefined>((t, k) => (t && typeof t !== 'string' ? t[k] : undefined), tree);
const texts = (x: string | Tree | undefined): string[] => (x === undefined ? [] : typeof x === 'string' ? [x] : Object.values(x).flatMap(texts));
/** A namespace's strings, or a key's and its plural forms'. */
const under = (tree: Tree, path: string): string[] => {
  const whole = at(tree, path);
  if (whole !== undefined) return texts(whole);
  const [parent, key] = [path.slice(0, path.lastIndexOf('.')), path.slice(path.lastIndexOf('.') + 1)];
  const beside = at(tree, parent);
  return beside && typeof beside !== 'string' ? Object.entries(beside).flatMap(([k, v]) => (k.startsWith(`${key}_`) ? texts(v) : [])) : [];
};

/** The rows' strings in a language. A key Arabic doesn't have shows in English, so English's stand with Arabic's. */
const templates = (language: 'en' | 'ar'): string[] => ROW_STRINGS.flatMap((ns) => under((language === 'ar' ? ar : en) as unknown as Tree, ns));

/** What the rows put in the strings: surahs, dates, hours, numbers. In the language of the moment (i18n.changeLanguage). */
const values = (): string[] => [
  ...Array.from({ length: 114 }, (_, i) => surahName(i + 1)),
  ...Array.from({ length: 12 }, (_, m) => formatDate(new Date(2026, m, 28), { day: 'numeric', month: 'long' })),
  ...Array.from({ length: 12 }, (_, m) => formatDate(new Date(2026, m, 28), { day: 'numeric', month: 'short' })),
  // Days as the panel names them, in full and short.
  ...Array.from({ length: 12 }, (_, m) => dayMonth(new Date(2026, m, 28), { month: 'short', year: true })),
  ...Array.from({ length: 12 }, (_, m) => dayMonth(new Date(2026, m, 28), { year: true })),
  ...Array.from({ length: 7 }, (_, d) => weekdayName(new Date(2026, 10, 1 + d), 'long')),
  ...Array.from({ length: 7 }, (_, d) => dayMonth(new Date(2026, 10, 1 + d), { weekday: 'long' })),
  ...Array.from({ length: 7 }, (_, d) => dayMonth(new Date(2026, 10, 1 + d), { weekday: 'short', month: 'short' })),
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
