// The few words on the sun (ACT-57; Majd, Dec 1 2026: "some sort of subtle labels on the sun would be helpful to know what i'm looking
// at"). Two kinds, and no legend:
//
//   the dial   juz numbers just outside their rays, the first with its name: where the Qur'an begins and which way it goes round
//   the words  on the light itself, at rest: "Today" by the latest day's dot (or "4 days ago"), "24 days ago" at the shortest ray's tip, "Late" in a
//              slice, "Not yet" by the dots: what a long one, a short one, a missing one means
//
// Each is there only where it touches nothing: no ray, no dot, no other label, and inside the box. Pure.

import { formatNumeral, t } from '../i18n';
import { rayShare, stretchAt, sunPoint, todayPage, todayTurn, waited, type Arc, type SunFrame, type SunPage } from './sunView';
import type { CutLayout } from './sunCut';
import { MARK_TURN, shortest } from './sunMove';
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
  /** How far from the middle its near edge is, whichever way the sun is turned: clear of what is drawn there. */
  near: number;
  width: number;
  height: number;
}
type Placed = Pick<DialLabel, 'turn' | 'near' | 'width' | 'height'>;

/** How far from the middle its own middle is, with the sun turned so far: it stays upright, so beside the sun it takes more room than over it. */
export function dialRadius({ turn, near, width, height }: Placed, turned: number): number {
  'worklet';
  const a = (turn + turned) * 2 * Math.PI;
  return near + (width / 2) * Math.abs(Math.sin(a)) + (height / 2) * Math.abs(Math.cos(a));
}

/** Whether all of it is in the box there. */
export function dialFits(label: Placed, size: number, turned: number): boolean {
  'worklet';
  const a = (label.turn + turned) * 2 * Math.PI;
  const radius = dialRadius(label, turned);
  return radius * Math.abs(Math.sin(a)) + label.width / 2 <= size / 2 - 2 && radius * Math.abs(Math.cos(a)) + label.height / 2 <= size / 2 - 2;
}

/** A number this near the mark gives way to it (in turns), and what it is as wide as there. */
const MARK_ROOM = 9 / 360;
export const dialHalf = ({ near, width }: Pick<DialLabel, 'near' | 'width'>): number => {
  'worklet';
  return width / (2 * 2 * Math.PI * near);
};
export function dialByMark(label: Placed, turned: number): boolean {
  'worklet';
  return Math.abs(shortest(label.turn + turned - MARK_TURN)) < MARK_ROOM + dialHalf(label);
}

/** The words' size, and how much of the text size they follow. */
export const LABEL_SIZE = 11;
export const LABEL_MOST = 1.25;
/** No two numbers nearer than this. */
export const DIAL_GAP = 22 / 360;
/** And none further than twice this beside its place. */
export const DIAL_ASIDE = 16 / 360;
/** The room between one and a ray. */
export const DIAL_CLEAR = 6;
/** The ways the sun is turned that are looked at. */
export const TURNS = Array.from({ length: 24 }, (_, k) => k / 24);

/** A label's width, a little over what it is drawn at (sunLabels.test measures it). */
export const labelWidth = (text: string, size: number): number => Math.ceil([...text].length * size * 0.6 + 2);

const apart = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));

/** How far out the sun is drawn at a place in the circle. */
function reaches(
  layout: CutLayout,
  pages: readonly SunPage[],
  days: number,
  { outer, inner }: Pick<SunFrame, 'outer' | 'inner'>,
): { ends: number[]; outs: number[] } {
  const of = new Map(pages.map((p) => [p.page, p]));
  const sliced = new Set(layout.slices.flat().map((c) => c.page));
  const ends = layout.cells.map((c) => c.arc.to);
  const outs = layout.cells.map(({ page }) => {
    const p = of.get(page);
    if (!p) return inner + 4;
    if (p.late) return sliced.has(page) ? inner : inner + (outer - inner) * 0.55;
    return p.state === 'dated' ? inner + (outer - inner) * rayShare(waited(p.wait, days)) : inner + 6;
  });
  return { ends, outs };
}

/** Whether two numbers have room between them with the sun turned so far. */
export function clearOf(a: DialLabel, b: DialLabel, turned: number): boolean {
  const [p, q] = [a, b].map((l) => {
    const [r, angle] = [dialRadius(l, turned), (l.turn + turned) * 2 * Math.PI];
    return { x: r * Math.sin(angle), y: r * Math.cos(angle) };
  });
  return Math.abs(p.x - q.x) >= (a.width + b.width) / 2 + 3 || Math.abs(p.y - q.y) >= (a.height + b.height) / 2 + 2;
}

/** The juz numbers round the sun: the first and the last there is, then the tens, then the fives, where there is room. */
export function dialLabels(
  layout: CutLayout,
  pages: readonly SunPage[],
  days: number,
  frame: Pick<SunFrame, 'outer' | 'inner' | 'size'>,
  scale: number,
): DialLabel[] {
  /** Each juz's part of the circle, and where its rays are. */
  const at = new Map<number, Arc & { pages: number[] }>();
  for (const { page } of pages) {
    const juz = getJuzForPage(page);
    const { from, to } = layout.arcs[page - 1];
    const was = at.get(juz);
    at.set(juz, { from: was?.from ?? from, to, pages: [...(was?.pages ?? []), (from + to) / 2] });
  }
  const all = [...at.keys()];
  if (all.length === 0) return [];
  const today = todayPage(pages);
  const dot = today == null ? null : todayTurn(layout, today);
  const dotAt = frame.outer + 11;
  const { ends, outs } = reaches(layout, pages, days, frame);
  /** The furthest out there is this near a place. */
  const most = (turn: number, spread: number): number => {
    const from = turn - spread - Math.floor(turn - spread);
    let i = stretchAt(ends, from);
    let gone = ends[i] - from;
    let out = outs[i];
    // Once round at most, whatever the cells.
    for (let n = 1; n < ends.length && gone < 2 * spread; n++) {
      i = (i + 1) % ends.length;
      gone += layout.cells[i].arc.to - layout.cells[i].arc.from;
      out = Math.max(out, outs[i]);
    }
    return out;
  };
  /**
   * Where it stands: over the ray in the middle of its own (one juz alone: the first it can), or a little to the side if today's dot is
   * there. A little, and always by a ray: one page may be the whole circle (Dec 1 2026: "Juz 30" far from the only ray there was).
   */
  const spots = (juz: number) => {
    const { from, to, pages: its } = at.get(juz)!;
    const aside = Math.min((to - from) / 4, DIAL_ASIDE);
    const places = all.length === 1 ? its : [its[(its.length - 1) >> 1]];
    return [...places, ...places.flatMap((x) => [1, -1, 1.5, -1.5, 2, -2].map((k) => x + k * aside))].filter((x) => x >= from && x <= to);
  };
  const label = (juz: number, turn: number, first: boolean): DialLabel => {
    const text = first ? t('sun.dialFirst', { juz: formatNumeral(String(juz)) }) : formatNumeral(String(juz));
    const width = labelWidth(text, LABEL_SIZE * scale);
    const height = LABEL_SIZE * scale * 1.25;
    // As near as it can be and still clear of every ray it could be over, upright as it stays while the sun turns.
    let near = frame.inner + 10;
    while (near < frame.outer + DIAL_CLEAR) {
      const spread = Math.asin(Math.min(1, Math.hypot(width, height) / 2 / (near + height / 2))) / (2 * Math.PI);
      if (near >= most(turn, spread) + DIAL_CLEAR) break;
      near += 2;
    }
    return { key: `juz-${juz}`, text, turn, near, width, height };
  };
  // Today's dot goes round with them, and they stay upright: it is clear of them whichever way the sun is turned.
  const clear = (l: DialLabel) =>
    dot == null ||
    apart(l.turn, dot) > 0.16 ||
    TURNS.every((k) => {
      const [a, b, radius] = [(l.turn + k) * 2 * Math.PI, (dot + k) * 2 * Math.PI, dialRadius(l, k)];
      const [x, y] = [Math.abs(radius * Math.sin(a) - dotAt * Math.sin(b)), Math.abs(radius * Math.cos(a) - dotAt * Math.cos(b))];
      return Math.hypot(Math.max(0, x - l.width / 2), Math.max(0, y - l.height / 2)) >= 8;
    });
  const chosen: { juz: number; turn: number }[] = [];
  const take = (juz: number): boolean => {
    if (chosen.some((c) => c.juz === juz)) return true;
    // As wide as it may be: which is the first isn't known until all are chosen. Best where it is there at rest.
    let turn: number | undefined;
    for (const x of spots(juz)) {
      if (!chosen.every((c) => apart(c.turn, x) >= DIAL_GAP)) continue;
      const l = label(juz, x, true);
      if (!clear(l)) continue;
      turn ??= x;
      if (!dialFits(l, frame.size, 0) || dialByMark(l, 0)) continue;
      turn = x;
      break;
    }
    if (turn != null) chosen.push({ juz, turn });
    return turn != null;
  };
  // Where it begins, whatever else there is room for.
  all.slice(0, 3).some(take);
  take(all[all.length - 1]);
  all.filter((j) => j % 10 === 0).forEach(take);
  all.filter((j) => j % 5 === 0).forEach(take);
  // Upright, two that are apart here may meet when the sun is turned: the first stays.
  const kept: DialLabel[] = [];
  for (const { juz, turn } of chosen.sort((a, b) => a.juz - b.juz)) {
    const l = label(juz, turn, kept.length === 0);
    if (kept.every((o) => TURNS.every((k) => clearOf(l, o, k)))) kept.push(l);
  }
  return kept;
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
  const { ends, outs } = reaches(layout, pages, days, frame);
  const c = frame.size / 2;
  const sg = frame.mirrored ? -1 : 1;
  const today = todayPage(pages);
  const bead = today == null ? null : { ...sunPoint(frame, frame.outer + 11, todayTurn(layout, today)), turn: todayTurn(layout, today) };
  const taken: { x: number; y: number; width: number; height: number }[] = dial.map((d) => ({
    ...sunPoint(frame, dialRadius(d, 0), d.turn),
    width: d.width,
    height,
  }));
  // The mark at 6 o'clock.
  taken.push({ ...sunPoint(frame, frame.outer + (frame.size >= 400 ? 18 : 12), 0.5), width: 14, height: 16 });
  const turnOf = (x: number, y: number) => Math.atan2(x * sg, -y) / (2 * Math.PI);
  /** How far from the middle a line out of it at a turn comes into a box; null where it doesn't. */
  const meets = (x: number, y: number, w: number, h: number, turn: number): number | null => {
    const [dx, dy] = [sg * Math.sin(turn * 2 * Math.PI), -Math.cos(turn * 2 * Math.PI)];
    let [from, to] = [0, Infinity];
    for (const [d, lo, hi] of [[dx, x - w, x + w], [dy, y - h, y + h]]) {
      if (Math.abs(d) < 1e-9) {
        if (lo > 0 || hi < 0) return null;
        continue;
      }
      from = Math.max(from, Math.min(lo / d, hi / d));
      to = Math.min(to, Math.max(lo / d, hi / d));
    }
    return from <= to ? from : null;
  };
  /**
   * Whether no ray reaches into a box round (x, y), from the middle. Every ray near it is asked, at its edges and where the box is
   * nearest: points looked at round the box were 3 pt apart, and a ray is as thin as half of one (Dec 1 2026: "Today" over the only
   * ray there was between two gaps).
   */
  const rayFree = (x: number, y: number, w: number, h: number): boolean => {
    const at = { x: Math.max(Math.abs(x) - w, 0) * Math.sign(x), y: Math.max(Math.abs(y) - h, 0) * Math.sign(y) };
    const near = Math.hypot(at.x, at.y);
    if (near < frame.inner + 8) return false;
    const base = turnOf(x, y);
    // Most are over a ray by their middle.
    if (outs[stretchAt(ends, base - Math.floor(base))] + 3 > Math.hypot(x, y)) return false;
    const off = (px: number, py: number) => shortest(turnOf(px, py) - base);
    const corners = [off(x - w, y - h), off(x + w, y - h), off(x - w, y + h), off(x + w, y + h)];
    const [lo, hi] = [Math.min(...corners), Math.max(...corners)];
    const marks = [...corners, off(at.x, at.y)];
    const start = base + lo - Math.floor(base + lo);
    const first = stretchAt(ends, start);
    for (let n = 0; n < ends.length; n++) {
      const i = (first + n) % ends.length;
      const round = first + n >= ends.length ? 1 : 0;
      const [from, to] = [lo + layout.cells[i].arc.from + round - start, lo + ends[i] + round - start];
      if (from > hi) return true;
      if (outs[i] + 3 > near) {
        const within = (k: number) => Math.min(Math.max(k, Math.max(from, lo)), Math.min(to, hi));
        for (const k of [from, (from + to) / 2, to, ...marks]) {
          const d = meets(x, y, w, h, base + within(k));
          if (d != null && d < outs[i] + 3) return false;
        }
      }
    }
    return true;
  };
  const clear = (x: number, y: number, width: number): boolean => {
    if (x - width / 2 < 4 || x + width / 2 > frame.size - 4 || y - height / 2 < 0 || y + height / 2 > frame.size) return false;
    if (bead && Math.hypot(Math.max(0, Math.abs(x - bead.x) - width / 2), Math.max(0, Math.abs(y - bead.y) - height / 2)) < 7) return false;
    if (taken.some((o) => Math.abs(x - o.x) < (width + o.width) / 2 + 4 && Math.abs(y - o.y) < (height + o.height) / 2 + 2)) return false;
    return rayFree(x - c, y - c, width / 2 + 3, height / 2 + 2);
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

  // By the latest day's dot: when that was.
  if (bead) {
    const { wait } = of.get(today!)!;
    const text = wait === 0 ? t('sun.today') : t('sun.ago', { count: wait });
    put('today', text, round(bead, labelWidth(text, size), 10));
  }
  // The shortest there is, when it has waited a day or more (revised that day by the rest, it says nothing).
  const dated = layout.runs.filter((r) => !r.of.late && r.of.state === 'dated');
  const oldest = dated.reduce<(typeof dated)[number] | null>((a, r) => (a == null || r.of.wait > a.of.wait ? r : a), null);
  if (oldest && oldest.of.wait > 0 && (today == null || of.get(today)!.wait !== oldest.of.wait)) {
    const tip = frame.inner + full * rayShare(waited(oldest.of.wait, days));
    // Any ray of that day will do (a dozen of them are looked at): where its tip has room nearest by, and nowhere far from one.
    const its = dated.filter((r) => r.of.wait === oldest.of.wait);
    const mids = its
      .filter((_, i) => i % Math.ceil(its.length / 12) === 0)
      .map((r) => (r.cells[0].arc.from + r.cells[r.cells.length - 1].arc.to) / 2);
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
