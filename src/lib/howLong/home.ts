// How long things take, said where they start (HOME-13, Revisely Dev): in lines Home already has, so nothing is added to it.

import { between } from '../../i18n/between';
import { NBSP } from '../passages';
import type { TodayLines } from '../todayLines';
import { aboutWords, leftWords } from './words';

/** Kept whole: a line breaks before it, never inside it. */
const whole = (s: string) => s.split(' ').join(NBSP);

/**
 * Today's lines with how long is left: "Juz 25–26 · about 25 min left"; before anything, "about 40 min". Nothing when it isn't
 * known, when today is done or resting, or when the line says what comes first (pages carried in): one thing at a time.
 */
export function withLeft(lines: TodayLines, o: { left: number; started: boolean; carriedIn: boolean; aPage: number | null | undefined }): TodayLines {
  if (o.aPage == null || !(o.aPage > 0) || o.left <= 0 || lines.empty || lines.rest || (o.carriedIn && !o.started)) return lines;
  const words = whole(o.started ? leftWords(o.left * o.aPage) : aboutWords(o.left * o.aPage));
  return { ...lines, brief: lines.brief ? `${lines.brief}${between()}${words}` : words, label: `${lines.label}. ${words}` };
}
