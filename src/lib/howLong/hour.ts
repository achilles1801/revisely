// The hour (ACT-52, Revisely Dev): what is left to do today round a clock, a petal a page, as wide as a page usually takes. A page
// is fifteen fine rays, the fifteen lines of a page. Every petal of a kind is alike: no page's own time is kept. Pure: hourDrawing
// gives paths; components/activity/HourArt draws them. A clock is never mirrored, in Arabic either.

import { saidMinutes } from './times';

export const PETAL_OUTER = 0.365;
export const PETAL_INNER = 0.2;
/** Lines on a page of the mushaf. */
export const LINES = 15;
/** A clock of more than this many hours isn't drawn: the words say how long. */
export const MOST_HOURS = 3;

const TAU = 2 * Math.PI;
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface HourInput {
  /** Pages to do today (or of a usual sitting), half a page as 0.5, and how many of them are done (a part of one: its lines). */
  pages: number;
  done: number;
  aPage: number;
}

export interface HourDrawing {
  size: number;
  hours: number;
  /** The petals done, and those to go, each as one path. */
  done: string;
  todo: string;
  petals: number;
  minutes: number;
  left: number;
  inner: number;
}

/** How many hours once round is: one while the whole, as it is said, is an hour. */
export const hoursFor = (minutes: number): number => Math.max(1, Math.ceil(saidMinutes(minutes) / 60));

export function hourDrawing({ pages, done, aPage }: HourInput, size: number): HourDrawing | null {
  const minutes = pages * aPage;
  const hours = hoursFor(minutes);
  if (!(minutes > 0) || hours > MOST_HOURS) return null;
  const c = size / 2;
  const [inner, outer] = [size * PETAL_INNER, size * PETAL_OUTER];
  const around = 60 * hours;
  const at = (r: number, m: number) => `${r2(c + r * Math.sin((TAU * m) / around))} ${r2(c - r * Math.cos((TAU * m) / around))}`;
  const out = { done: '', todo: '' };
  let petals = 0;
  for (let p = 0; p < Math.ceil(pages - 1e-9); p++) {
    const share = Math.min(1, pages - p);
    const from = p * aPage;
    const wide = share * aPage;
    const gap = Math.min(0.3 * hours, wide * 0.12);
    const lines = Math.max(1, Math.round(LINES * share));
    const step = (wide - gap) / lines;
    // As said, an hour and a minute is an hour: what is past the top is left out rather than drawn over the first petal.
    petals++;
    for (let i = 0; i < lines; i++) {
      const a = from + gap / 2 + step * (i + 0.1);
      const b = Math.min(around - 0.01, from + gap / 2 + step * (i + 0.9));
      if (b <= a) continue;
      const large = b - a > around / 2 ? 1 : 0;
      out[p + (share * (i + 1)) / lines <= done + 1e-9 ? 'done' : 'todo'] += `M${at(inner, a)}L${at(outer, a)}A${r2(outer)} ${r2(outer)} 0 ${large} 1 ${at(outer, b)}L${at(inner, b)}A${r2(inner)} ${r2(inner)} 0 ${large} 0 ${at(inner, a)}Z`;
    }
  }
  return { size, hours, ...out, petals, minutes, left: Math.max(0, pages - done) * aPage, inner };
}
