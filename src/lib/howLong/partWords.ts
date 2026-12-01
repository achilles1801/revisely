// What the time tab says of what is lit, and at rest (ACT-58, ACT-59). The number first; "about" wherever it is a division, and never
// anything of fast or slow.

import { formatNumber, t } from '../../i18n';
import { surahName } from '../passages';
import type { Part, Whole } from './parts';
import type { TimeKind } from './times';
import { timeWords } from './words';

export const partTitle = (p: Pick<Part, 'cut' | 'n'>): string => (p.cut === 'juz' ? t('common.juzN', { n: p.n }) : surahName(p.n));

/** "About 40 minutes to revise"; a day that was exactly it: "44 minutes to revise". */
export function partLine(p: Pick<Part, 'minutes' | 'about'>, kind: TimeKind): string {
  const time = p.about ? t('howLong.aboutTime', { time: timeWords(p.minutes) }) : timeWords(p.minutes);
  return kind === 'revise' ? t('howLong.partRevise', { time }) : kind === 'read' ? t('howLong.partRead', { time }) : t('howLong.partMemorize', { time });
}

/** "20 pages, timed on 3 days": what the time is of. Under a page it is the page it is on. */
export function partOf(p: Pick<Part, 'pages' | 'days'>): string {
  const n = Math.max(1, Math.round(p.pages));
  return t('howLong.partOf', { pages: t('howLong.partPages', { count: n, n: formatNumber(n) }), days: t('howLong.partDays', { count: p.days }) });
}

/** At rest: the day's pages, then the whole round. */
export function wholeLines(w: Whole, perDay: number): string[] {
  const day = t('howLong.wholeDay', { count: perDay, time: timeWords(w.day) });
  // A round of a day is the day, said already.
  return w.days <= 1 ? [day] : [day, t('howLong.wholeRound', { count: w.days, pages: formatNumber(w.pages), time: timeWords(w.round) })];
}
