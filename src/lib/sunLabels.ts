// The few words on the sun (ACT-57; Majd, Dec 1 2026: "some sort of subtle labels on the sun would be helpful to know what i'm looking
// at"). Two kinds, and no legend:
//
//   the dial   juz numbers just outside their rays, the first with its name: where the Qur'an begins and which way it goes round
//   the words  on the light itself, at rest: "Today" by the latest day's dot, "24 days ago" at the shortest ray's tip, "Late" in a
//              slice, "Not yet" by the dots: what a long one, a short one, a missing one means
//
// Each is there only where it touches nothing: no ray, no dot, no other label, and inside the box. Pure.

import { formatNumeral, t } from '../i18n';
import { rayShare, stretchAt, sunPoint, todayPage, todayTurn, waited, type Arc, type SunFrame, type SunPage } from './sunView';
import type { CutLayout } from './sunCut';
import { getJuzForPage } from './quranData';

export interface SunLabel {
  key: string;
  text: string;
  /** Its middle, in the box. */
  x: number;
  y: number;
  width: number;
}
export interface DialLabel {
  key: string;
  text: string;
  /** Where it is in the circle, at rest. */
  turn: number;
  /** And how far from the middle: clear of what is drawn there, whichever way the sun is turned. */
  radius: number;
  width: number;
}

/** The words' size, and how much of the text size they follow. */
export const LABEL_SIZE = 11;
export const LABEL_MOST = 1.25;
/** No two numbers nearer than this. */
const DIAL_GAP = 22 / 360;

/** A label's width, a little over what it is drawn at (sunLabels.test measures it). */
export const labelWidth = (text: string, size: number): number => Math.ceil([...text].length * size * 0.6 + 2);

const apart = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));

/** How far out the sun is drawn at a place in the circle. */
function reaches(
  layout: CutLayout,
  pages: readonly SunPage[],
  days: number,
  { outer, inner }: Pick<SunFrame, 'outer' | 'inner'>,
): (turn: number) => number {
  const of = new Map(pages.map((p) => [p.page, p]));
  const sliced = new Set(layout.slices.flat().map((c) => c.page));
  const ends = layout.cells.map((c) => c.arc.to);
  return (turn) => {
    const p = of.get(layout.cells[stretchAt(ends, turn - Math.floor(turn))].page);
    if (!p) return inner + 4;
    if (p.late) return sliced.has(p.page) ? inner : inner + (outer - inner) * 0.55;
    return p.state === 'dated' ? inner + (outer - inner) * rayShare(waited(p.wait, days)) : inner + 6;
  };
}

/** The juz numbers round the sun: the first and the last there is, then the tens, then the fives, where there is room. */
export function dialLabels(
  layout: CutLayout,
  pages: readonly SunPage[],
  days: number,
  frame: Pick<SunFrame, 'outer' | 'inner'>,
  scale: number,
): DialLabel[] {
  const at = new Map<number, Arc>();
  for (const { page } of pages) {
    const juz = getJuzForPage(page);
    const arc = layout.arcs[page - 1];
    at.set(juz, { from: at.get(juz)?.from ?? arc.from, to: arc.to });
  }
  const all = [...at.keys()];
  if (all.length === 0) return [];
  const today = todayPage(pages);
  const dot = today == null ? null : todayTurn(layout, today);
  const dotAt = frame.outer + 11;
  const reach = reaches(layout, pages, days, frame);
  /** Where over its pages it stands: their middle, or a quarter of the way if today's dot is there. One juz alone: where it begins. */
  const spots = (juz: number) => {
    const { from, to } = at.get(juz)!;
    return (all.length === 1 ? [0, 0.1, 0.2] : [0.5, 0.75, 0.25]).map((k) => from + (to - from) * k);
  };
  const label = (juz: number, turn: number, first: boolean): DialLabel => {
    const text = first ? t('sun.dialFirst', { juz: formatNumeral(String(juz)) }) : formatNumeral(String(juz));
    const width = labelWidth(text, LABEL_SIZE * scale);
    const half = width / 2 + 3;
    // Clear of every ray it could be over, upright as it stays while the sun turns.
    let radius = frame.inner + 10 + half;
    for (let k = 0; k < 4; k++) {
      const spread = Math.asin(Math.min(1, half / radius)) / (2 * Math.PI);
      let most = 0;
      for (let d = -spread; d <= spread; d += 0.002) most = Math.max(most, reach(turn + d));
      radius = Math.max(radius, most + 4 + half);
    }
    return { key: `juz-${juz}`, text, turn, radius, width };
  };
  // Today's dot goes round with them: as near now as ever.
  const clear = ({ turn, radius, width }: DialLabel) =>
    dot == null || Math.sqrt(radius ** 2 + dotAt ** 2 - 2 * radius * dotAt * Math.cos((turn - dot) * 2 * Math.PI)) >= width / 2 + 10;
  const chosen: { juz: number; turn: number }[] = [];
  const take = (juz: number): boolean => {
    if (chosen.some((c) => c.juz === juz)) return true;
    // As wide as it may be: which is the first isn't known until all are chosen.
    const turn = spots(juz).find((x) => clear(label(juz, x, true)) && chosen.every((c) => apart(c.turn, x) >= DIAL_GAP));
    if (turn != null) chosen.push({ juz, turn });
    return turn != null;
  };
  // Where it begins, whatever else there is room for.
  all.slice(0, 3).some(take);
  take(all[all.length - 1]);
  all.filter((j) => j % 10 === 0).forEach(take);
  all.filter((j) => j % 5 === 0).forEach(take);
  return chosen.sort((a, b) => a.juz - b.juz).map(({ juz, turn }, i) => label(juz, turn, i === 0));
}

/** The words on the light, at rest. */
export function restLabels(
  layout: CutLayout,
  pages: readonly SunPage[],
  days: number,
  frame: SunFrame,
  dial: readonly DialLabel[],
  scale: number,
): SunLabel[] {
  const size = LABEL_SIZE * scale;
  const height = size * 1.25;
  const of = new Map(pages.map((p) => [p.page, p]));
  const full = frame.outer - frame.inner;
  const reach = reaches(layout, pages, days, frame);
  const c = frame.size / 2;
  const sg = frame.mirrored ? -1 : 1;
  const polar = (x: number, y: number) => ({ turn: Math.atan2((x - c) * sg, c - y) / (2 * Math.PI), radius: Math.hypot(x - c, y - c) });
  const today = todayPage(pages);
  const bead = today == null ? null : { ...sunPoint(frame, frame.outer + 11, todayTurn(layout, today)), turn: todayTurn(layout, today) };
  const taken: { x: number; y: number; width: number; height: number }[] = dial.map((d) => ({
    ...sunPoint(frame, d.radius, d.turn),
    width: d.width,
    height,
  }));
  // The mark at 6 o'clock.
  taken.push({ ...sunPoint(frame, frame.outer + (frame.size >= 400 ? 18 : 12), 0.5), width: 14, height: 16 });
  const clear = (x: number, y: number, width: number): boolean => {
    if (x - width / 2 < 4 || x + width / 2 > frame.size - 4 || y - height / 2 < 0 || y + height / 2 > frame.size) return false;
    if (bead && Math.hypot(Math.max(0, Math.abs(x - bead.x) - width / 2), Math.max(0, Math.abs(y - bead.y) - height / 2)) < 7) return false;
    if (taken.some((o) => Math.abs(x - o.x) < (width + o.width) / 2 + 4 && Math.abs(y - o.y) < (height + o.height) / 2 + 2)) return false;
    // Every 3 pt of it is outside what is drawn there, with a little room.
    for (let dx = -width / 2 - 3; dx <= width / 2 + 3; dx += 3)
      for (let dy = -height / 2 - 2; dy <= height / 2 + 2; dy += 3) {
        const { turn, radius } = polar(x + dx, y + dy);
        if (radius < frame.inner + 8 || radius < reach(turn) + 3) return false;
      }
    return true;
  };
  const out: SunLabel[] = [];
  /** A label beside a ray that lies flat needs half its width to clear it. */
  const sideways = (turn: number, wait: number) => Math.abs(Math.sin(turn * 2 * Math.PI)) * (labelWidth(t('sun.ago', { count: wait }), size) / 2 - 4);
  const put = (key: string, text: string, places: readonly { x: number; y: number }[]) => {
    const width = labelWidth(text, size);
    const spot = places.find(({ x, y }) => clear(x, y, width));
    if (!spot) return;
    out.push({ key, text, ...spot, width });
    taken.push({ ...spot, width, height });
  };
  /** Round a point, nearest first. */
  const round = (p: { x: number; y: number }, width: number, from: number) =>
    [0, 4, 8, 12, 18, 24].flatMap((more) =>
      Array.from({ length: 16 }, (_, k) => {
        const a = (k * Math.PI) / 8;
        return {
          x: p.x + Math.sin(a) * (from + more + (width / 2) * Math.abs(Math.sin(a))),
          y: p.y - Math.cos(a) * (from + more + (height / 2) * Math.abs(Math.cos(a))),
        };
      }),
    );
  /** Out along a line, and a little either side of it. */
  const along = (turn: number, from: number) =>
    Array.from({ length: 30 }, (_, k) => from + k * 4).flatMap((r) =>
      [0, 0.004, -0.004, 0.01, -0.01, 0.018, -0.018].map((d) => sunPoint(frame, r, turn + d)),
    );

  if (bead && of.get(today!)!.wait === 0) put('today', t('sun.today'), round(bead, labelWidth(t('sun.today'), size), 10));
  // The shortest there is, when it has waited a day or more (revised that day by the rest, it says nothing).
  const dated = layout.runs.filter((r) => !r.of.late && r.of.state === 'dated');
  const oldest = dated.reduce<(typeof dated)[number] | null>((a, r) => (a == null || r.of.wait > a.of.wait ? r : a), null);
  if (oldest && oldest.of.wait > 0 && (today == null || of.get(today)!.wait !== oldest.of.wait)) {
    const tip = frame.inner + full * rayShare(waited(oldest.of.wait, days));
    // Any ray of that day will do: where its tip has room nearest by, and nowhere far from one.
    const mids = dated.filter((r) => r.of.wait === oldest.of.wait).map((r) => (r.cells[0].arc.from + r.cells[r.cells.length - 1].arc.to) / 2);
    const places = [0, 4, 8, 12, 16, 20, 26, 32].flatMap((more) =>
      mids.flatMap((mid) =>
        [0, 0.006, -0.006, 0.014, -0.014, 0.024, -0.024].map((d) =>
          sunPoint(frame, tip + 6 + height / 2 + more + sideways(mid, oldest.of.wait), mid + d),
        ),
      ),
    );
    put('oldest', t('sun.ago', { count: oldest.of.wait }), places);
  }
  const slice = layout.slices.reduce<(typeof layout.slices)[number] | null>((a, s) => {
    const w = (x: typeof s) => x[x.length - 1].arc.to - x[0].arc.from;
    return a == null || w(s) > w(a) ? s : a;
  }, null);
  if (slice) put('late', t('sun.late'), along((slice[0].arc.from + slice[slice.length - 1].arc.to) / 2, frame.inner + 14));
  const fresh = layout.runs.find((r) => !r.of.late && r.of.state !== 'dated');
  if (fresh && pages.filter((p) => p.state !== 'dated' && !p.late).length >= 0.2 * pages.length) {
    const { from } = fresh.cells[0].arc;
    const { to } = fresh.cells[fresh.cells.length - 1].arc;
    put('notYet', t('sun.notYet'), along((from + to) / 2, frame.inner + 18));
  }
  return out;
}
