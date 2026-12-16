// The timeline's one line (MEM-14), as drawn: from where they left off down to what is oldest on show, whole and thick where they
// memorized, loose and dotted through a break. Pure: the blocks' places on the page go in, paths come out. All in points, x from
// the page's start (the line is the same mirrored, so right to left needs nothing).

/** How wide the line's own column is, and where its middle runs. */
export const THREAD_WIDTH = 26;
const X = THREAD_WIDTH / 2;
/** The thick part, the thin part that joins two of them, the dotted. */
export const THICK = 10;
export const THIN = 3;
export const LOOSE = 2;
/** The ring at its living end, and the dot it began with. */
const END_R = 7;
const END_Y = 13;
const START_R = 4;
/** A loose part's wave: half its length, and how far it leans. */
const HALF = 15;
const LEAN = 9;
/** Room between a thick part and the edge of its block. */
const INSET = 4;

/** A block on the page: its kind, and where it was laid out. */
export interface ThreadBlock {
  key: string;
  kind: 'end' | 'stretch' | 'worked' | 'break' | 'start' | 'more';
  y: number;
  height: number;
}

export interface ThreadPart {
  key: string;
  /** `whole` thick, `hollow` worked on with nothing marked (its edge dotted), `join` thin, `loose` dotted; a `ring` and a `dot` are its two ends. */
  kind: 'whole' | 'hollow' | 'join' | 'loose' | 'ring' | 'dot';
  path: string;
}

const round = (n: number) => Math.round(n * 100) / 100;

/** A loose line from one height to another: it leans one way and the other, and ends in the middle. */
export function loose(from: number, to: number): string {
  let d = `M${X} ${round(from)}`;
  const waves = Math.max(1, Math.round((to - from) / (2 * HALF)));
  const half = (to - from) / (2 * waves);
  for (let i = 0; i < waves * 2; i++) d += ` q${i % 2 === 0 ? LEAN : -LEAN} ${round(half / 2)} 0 ${round(half)}`;
  return d;
}

const line = (from: number, to: number) => `M${X} ${round(from)} L${X} ${round(to)}`;
const ring = (y: number, r: number) => `M${X - r} ${round(y)} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** Blocks from the top of the page down, those not laid out yet left out. Nothing for no block. */
export function threadParts(blocks: readonly ThreadBlock[]): ThreadPart[] {
  const parts: ThreadPart[] = [];
  /** Where the line has come to, and whether what came before it is loose. */
  let at: number | null = null;
  let came: 'whole' | 'loose' = 'whole';
  const join = (key: string, to: number, next: 'whole' | 'loose') => {
    if (at == null || to - at < 1) return;
    const isLoose = came === 'loose' || next === 'loose';
    parts.push({ key: `to-${key}`, kind: isLoose ? 'loose' : 'join', path: isLoose ? loose(at, to) : line(at, to) });
  };
  for (const b of blocks) {
    const bottom = b.y + b.height;
    if (b.kind === 'end') {
      parts.push({ key: b.key, kind: 'ring', path: ring(b.y + END_Y, END_R) });
      at = b.y + END_Y + END_R;
      came = 'whole';
    } else if (b.kind === 'break') {
      const to = bottom;
      parts.push({ key: b.key, kind: 'loose', path: loose(at ?? b.y, to) });
      at = to;
      came = 'loose';
    } else if (b.kind === 'stretch' || b.kind === 'worked') {
      const [top, end] = [b.y + INSET, Math.max(b.y + INSET + THICK, bottom - INSET)];
      join(b.key, top, came === 'loose' ? 'loose' : 'whole');
      const r = THICK / 2;
      parts.push(
        b.kind === 'stretch'
          ? { key: b.key, kind: 'whole', path: line(top + r, end - r) }
          : { key: b.key, kind: 'hollow', path: `M${X - r + 1} ${round(top + r)} a${r - 1} ${r - 1} 0 0 1 ${2 * r - 2} 0 L${X + r - 1} ${round(end - r)} a${r - 1} ${r - 1} 0 0 1 ${2 - 2 * r} 0 Z` },
      );
      at = end;
      came = 'whole';
    } else if (b.kind === 'start') {
      const y = b.y + END_Y;
      join(b.key, y - START_R, came);
      parts.push({ key: b.key, kind: 'dot', path: ring(y, START_R) });
      at = null;
    } else {
      // More below: it goes on, loose, to the words that show it.
      if (at != null) parts.push({ key: b.key, kind: 'loose', path: loose(at, bottom - 8) });
      at = null;
    }
  }
  return parts;
}
