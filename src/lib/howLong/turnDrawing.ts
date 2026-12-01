// The time tab, drawn (ACT-59): a petal a part or a day, from the middle's rim out as far as it takes long, with the corners of Coverage's
// petals; what is lit a little longer; and the few words on it, as Coverage has them (ACT-57): what is round the circle, and how long the
// longest is, so a petal's length means something. Pure; components/howLong/TimeSun draws it.

import { formatDay, formatNumeral, t } from '../../i18n';
import type { CutLayout } from '../sunCut';
import { LIT_LEAST, type PetalEnd } from '../sunDrawing';
import { clearOf, DIAL_CLEAR, DIAL_GAP, dialByMark, dialFits, dialRadius, LABEL_SIZE, labelWidth, TURNS, type DialLabel, type SunLabel } from '../sunLabels';
import { dotPath, sunPoint, type Arc, type SunFrame } from '../sunView';
import { shiftDay } from '../dayKeys';
import { timeLayout, WIDEST, wrapped, type Timed } from './turn';
import { juzOfSurah, type TimeView } from './turnView';
import { timeLabels } from './words';

export interface TimeDrawing {
  layout: CutLayout;
  lengths: number[];
  /** Every petal, as one shape. */
  petals: string;
  /** Each one lit: its full length behind it, and itself a little longer. */
  behind: string[];
  lit: string[];
  /** Days with no minutes of their own. */
  dots: string;
  ends: PetalEnd[];
  dial: DialLabel[];
  /** At rest: how long the longest is, and Today by the mark. */
  rest: SunLabel[];
}

/** A petal starts this far out from the rim; lit, it is this much longer. */
const RIM = 4;
const LIT_OUT = 8;
const CORNER = 7;
/** A month that began this near to today (in turns) isn't written. */
const BY_TODAY = 32 / 360;

const n2 = (n: number) => Math.round(n * 100) / 100;

/** One petal, its outer corners round: from `from` to `to` out, over a part of the circle. */
export function petalPath(frame: SunFrame, arc: Arc, from: number, to: number): string {
  if (to <= from || arc.to <= arc.from) return '';
  const at = (r: number, turn: number) => {
    const { x, y } = sunPoint(frame, r, turn);
    return `${n2(x)} ${n2(y)}`;
  };
  const c = Math.min(CORNER, (arc.to - arc.from) * Math.PI * to, (to - from) / 2);
  const k = c / (2 * Math.PI * to);
  const big = arc.to - arc.from > 0.5 ? 1 : 0;
  const [on, back] = frame.mirrored ? [0, 1] : [1, 0];
  const [r, r0] = [n2(to), n2(from)];
  return (
    `M${at(from, arc.from)}L${at(to - c, arc.from)}Q${at(to, arc.from)} ${at(to, arc.from + k)}` +
    `A${r} ${r} 0 ${big} ${on} ${at(to, arc.to - k)}Q${at(to, arc.to)} ${at(to - c, arc.to)}` +
    `L${at(from, arc.to)}A${r0} ${r0} 0 ${big} ${back} ${at(from, arc.from)}Z`
  );
}

/** As wide as what can be seen at the mark, whatever the petal's own width. */
function widened(arc: Arc): Arc {
  const mid = (arc.from + arc.to) / 2;
  const half = Math.max(LIT_LEAST, arc.to - arc.from) / 2;
  return { from: mid - half, to: mid + half };
}

/** `mark`: it is turned under one; none with Reduce Motion, and then every number round it is there. */
export function timeDrawing(view: TimeView, frame: SunFrame, today: string, scale: number, mark = true): TimeDrawing {
  const { layout, lengths } = timeLayout(view.cut, view.of);
  const { inner, outer } = frame;
  /** How far out each goes; 0 for none. */
  const reach = lengths.map((l) => (l > 0 ? RIM + (outer - inner - RIM) * l : 0));
  const dial = timeDial(view, layout, reach, frame, today, scale);
  return {
    layout,
    lengths,
    petals: layout.units.map((u, i) => petalPath(frame, u.arc, inner + RIM, inner + reach[i])).join(''),
    behind: layout.units.map((u) => petalPath(frame, widened(u.arc), inner + RIM, outer + LIT_OUT)),
    lit: layout.units.map((u, i) => (reach[i] > 0 ? petalPath(frame, widened(u.arc), inner + RIM, inner + reach[i] + LIT_OUT) : '')),
    dots: layout.units.map((u, i) => (view.dots.has(u.unit) ? dotPath(frame, inner + RIM + 3, (u.arc.from + u.arc.to) / 2, 1.6) : '')).join(''),
    ends: layout.units.flatMap((u, i) => wrapped(u.arc).map((a) => ({ ...a, length: Math.max(RIM, reach[i]) }))).sort((a, b) => a.from - b.from),
    dial,
    rest: restWords(view, layout, reach, frame, dial, scale, mark),
  };
}

/** What is written round it, the most wanted first: a unit's place, and its words. */
export function dialWords({ cut, of }: Pick<TimeView, 'cut' | 'of'>, today: string): { i: number; text: string; juz?: number }[] {
  const n = of.length;
  if (n === 0) return [];
  const last = n - 1;
  if (cut === 'day') {
    // Each month, by its first day. Today is at the mark.
    const day = (i: number) => shiftDay(today, -of[i].n);
    const starts = of.flatMap((_, i) => (i < last && day(i).slice(0, 7) !== day(i + 1).slice(0, 7) ? [i] : []));
    // Beside Today it would be read with it ("Nov | Today").
    const near = (i: number) => i * Math.min(1 / n, WIDEST) < BY_TODAY;
    return starts.filter((i) => !near(i)).map((i) => ({ i, text: formatDay(day(i), { month: 'short' }, 'en-GB') }));
  }
  // The juz they are in, as on Coverage: the first and the last, the tens, the fives, and any there is room for.
  const juz = of.map((o) => (cut === 'juz' ? o.n : juzOfSurah(o.n)[0]));
  const firsts = juz.flatMap((j, i) => (i === 0 || juz[i - 1] !== j ? [i] : []));
  const ordered = [firsts[0], firsts[firsts.length - 1], ...firsts.filter((i) => juz[i] % 10 === 0), ...firsts.filter((i) => juz[i] % 5 === 0), ...firsts];
  return [...new Set(ordered)].map((i) => ({ i, text: formatNumeral(String(juz[i])), juz: juz[i] }));
}

function timeDial(view: TimeView, layout: CutLayout, reach: readonly number[], frame: SunFrame, today: string, scale: number): DialLabel[] {
  const { inner, outer } = frame;
  const mid = (i: number) => (layout.units[i].arc.from + layout.units[i].arc.to) / 2;
  const height = LABEL_SIZE * scale * 1.25;
  /** The furthest out anything is this near a place. */
  const most = (turn: number, spread: number) =>
    layout.units.reduce((far, u, i) => {
      const apart = Math.abs(mid(i) - turn - Math.round(mid(i) - turn));
      return apart <= spread + (u.arc.to - u.arc.from) / 2 ? Math.max(far, inner + reach[i]) : far;
    }, inner + RIM);
  const label = (i: number, text: string): DialLabel => {
    const width = labelWidth(text, LABEL_SIZE * scale);
    let near = inner + 10;
    while (near < outer + DIAL_CLEAR) {
      const spread = Math.asin(Math.min(1, Math.hypot(width, height) / 2 / (near + height / 2))) / (2 * Math.PI);
      if (near >= most(mid(i), spread) + DIAL_CLEAR) break;
      near += 2;
    }
    return { key: `${view.cut}-${view.of[i].n}`, text, turn: mid(i), near, width, height };
  };
  const words = dialWords(view, today);
  const first = words.reduce((a, w) => Math.min(a, w.i), Infinity);
  const out: DialLabel[] = [];
  for (const { i, text, juz } of words) {
    // The first says what the numbers are.
    const l = label(i, juz != null && i === first ? t('sun.dialFirst', { juz: text }) : text);
    const apart = (o: DialLabel) => Math.abs(o.turn - l.turn - Math.round(o.turn - l.turn));
    if (!TURNS.some((k) => dialFits(l, frame.size, k))) continue;
    // Upright as they stay, two that are apart here may meet when it is turned: the first stays.
    if (out.every((o) => apart(o) >= DIAL_GAP && TURNS.every((k) => clearOf(l, o, k)))) out.push(l);
  }
  return out;
}

/** At rest: Today beside the mark, for days; and how long the longest is, by its tip. Each only where it touches nothing. */
function restWords({ cut, of }: TimeView, layout: CutLayout, reach: readonly number[], frame: SunFrame, dial: readonly DialLabel[], scale: number, mark: boolean): SunLabel[] {
  const size = LABEL_SIZE * scale;
  const height = size * 1.25;
  const out: SunLabel[] = [];
  const foot = { ...sunPoint(frame, frame.outer + (frame.size >= 400 ? 18 : 12), 0.5), width: 14, height: 16 };
  const shown = dial.filter((d) => dialFits(d, frame.size, 0) && !(mark && dialByMark(d, 0))).map((d) => ({ ...sunPoint(frame, dialRadius(d, 0), d.turn), width: d.width, height: d.height }));
  const clear = (x: number, y: number, width: number) =>
    x - width / 2 >= 4 &&
    x + width / 2 <= frame.size - 4 &&
    y - height / 2 >= 0 &&
    y + height / 2 <= frame.size &&
    [...shown, ...(mark ? [foot] : []), ...out.map((o) => ({ ...o, height }))].every((o) => Math.abs(x - o.x) >= (width + o.width) / 2 + 4 || Math.abs(y - o.y) >= (height + o.height) / 2 + 2);
  if (cut === 'day' && of[0]?.n === 0) {
    const text = t('common.today');
    const width = labelWidth(text, size);
    const x = foot.x + (frame.mirrored ? -1 : 1) * (mark ? width / 2 + 12 : 0);
    if (clear(x, foot.y, width)) out.push({ key: 'today', text, x, y: foot.y, width });
  }
  const longest = of.reduce((a, o, i) => (a < 0 || o.minutes > of[a].minutes ? i : a), -1);
  if (longest < 0 || of[longest].minutes <= 0) return out;
  const { arc } = layout.units[longest];
  const mid = (arc.from + arc.to) / 2;
  for (const { text, width, more } of timeLabels(of[longest].minutes).flatMap((l) => [0, 4, 8, 14, 20].map((m) => ({ text: l, width: labelWidth(l, size), more: m })))) {
    for (const d of [0, 0.006, -0.006, 0.014, -0.014, 0.024, -0.024, 0.036, -0.036]) {
      // Past every petal's end (it is the longest), by as much as it is wide or tall there.
      const a = (mid + d) * 2 * Math.PI;
      const r = frame.inner + reach[longest] + 6 + more + (width / 2) * Math.abs(Math.sin(a)) + (height / 2) * Math.abs(Math.cos(a));
      const { x, y } = sunPoint(frame, r, mid + d);
      if (clear(x, y, width)) return [...out, { key: 'longest', text, x, y, width }];
    }
  }
  return out;
}
