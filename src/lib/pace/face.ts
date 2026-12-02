// Pace's clock (ACT-63): the one picture everybody reads minutes from. Its marks are a clock's and its sweep is the answer, from 12 to
// where it says and no further. Pure.

export interface Face {
  /** The minutes once round: an hour; from three hours, twelve; over twelve, a day. */
  full: 60 | 720 | 1440;
  /** Whole times round, under the sweep, and the share of the round in hand. */
  laps: number;
  share: number;
}

export function faceOf(minutes: number): Face {
  const full = minutes > 720 ? 1440 : minutes >= 180 ? 720 : 60;
  const round = Math.max(0, minutes) / full;
  // A whole number of times round is drawn full, not empty.
  const laps = round > 0 && Number.isInteger(round) ? round - 1 : Math.floor(round);
  return { full, laps, share: round - laps };
}

const n2 = (n: number) => Math.round(n * 100) / 100;

/** A point at a radius, `turn` of the way round from 12. */
export function onFace(size: number, radius: number, turn: number): { x: number; y: number } {
  const a = turn * 2 * Math.PI;
  return { x: size / 2 + radius * Math.sin(a), y: size / 2 - radius * Math.cos(a) };
}

/** The sweep: a band from 12 to `share` of the way round. Its corners are round and its ends add nothing to it. */
export function sweepPath(size: number, radius: number, width: number, share: number): string {
  const t = Math.min(0.9999, Math.max(0, share));
  if (t === 0) return '';
  const [a, b] = [radius - width / 2, radius + width / 2];
  const at = (turn: number, r: number) => {
    const { x, y } = onFace(size, r, turn);
    return `${n2(x)} ${n2(y)}`;
  };
  const long = t * 2 * Math.PI * radius;
  const e = Math.min(width / 2, long / 2) / (2 * Math.PI * radius);
  const large = t - 2 * e > 0.5 ? 1 : 0;
  return (
    `M${at(e, b)}A${n2(b)} ${n2(b)} 0 ${large} 1 ${at(t - e, b)}Q${at(t, b)} ${at(t, radius)}Q${at(t, a)} ${at(t - e, a)}` +
    `A${n2(a)} ${n2(a)} 0 ${large} 0 ${at(e, a)}Q${at(0, a)} ${at(0, radius)}Q${at(0, b)} ${at(e, b)}Z`
  );
}

/** The marks round it: sixty, every fifth one longer. */
export function marksPath(size: number, radius: number, long: boolean): string {
  let d = '';
  for (let i = 0; i < 60; i++) {
    if ((i % 5 === 0) !== long) continue;
    const from = onFace(size, radius, i / 60);
    const to = onFace(size, radius + (long ? 8 : 4), i / 60);
    d += `M${n2(from.x)} ${n2(from.y)}L${n2(to.x)} ${n2(to.y)}`;
  }
  return d;
}
