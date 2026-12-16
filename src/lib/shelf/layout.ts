// Where each book stands (ACT-60). Pure. A book says its days along its spine and its juz at the foot; it is never too thin for them:
// when a shelf is too short for all of them, there are more shelves, and the page scrolls.

import type { Book } from './books';

/** Between one book and the next. */
export const BOOK_GAP = 3;
/** The widest a book's place is: one juz isn't a wall. */
export const WIDEST = 64;
/** The thinnest, at the usual text size: its days are 15 pt along it and its juz 12.5 pt across. */
export const THINNEST = 19;
/** From this wide one shelf is enough; thinner, they go on more. */
export const ROOMY = 26;
/** Chrome's words grow this far (components/activity/ChromeText). */
export const MOST_SCALE = 1.4;
/** A shelf's board, and under it before the next. */
export const BOARD = 8;
export const BETWEEN = 8;
export const TALLEST = 310;
export const SHORTEST = 112;

export interface BookPlace {
  juz: number;
  /** From the shelf's start (its left, in Arabic its right) to the place's, and the place's width; the book is as wide as its share. */
  start: number;
  slot: number;
  width: number;
  /** Pulled out this far: it is late. */
  pull: number;
}

export interface ShelfRow {
  places: BookPlace[];
  /** Its board's top, and where its books stand from. */
  top: number;
}

export interface ShelfLayout {
  rows: ShelfRow[];
  width: number;
  height: number;
  /** A book's height, and how far a late one and a picked one are pulled out. */
  book: number;
  pull: number;
  lift: number;
  /**
   * The type along the spine and at the foot, and the room at the head (the word "late") and at the foot (the juz); `wide`: "juz" is
   * over the number, "late" reads across.
   */
  days: number;
  number: number;
  head: number;
  foot: number;
  wide: boolean;
}

/** The fewest shelves on which every book is wide enough for its words. */
export function shelvesFor(n: number, width: number, fontScale: number): number {
  if (n <= 1) return 1;
  if (width / n >= ROOMY * scaled(fontScale)) return 1;
  const least = THINNEST * scaled(fontScale);
  for (let rows = 2; rows < n; rows++) if (width / Math.ceil(n / rows) >= least) return rows;
  return n;
}

const tenth = (n: number) => Math.floor(n * 10) / 10;
const scaled = (fontScale: number) => Math.min(Math.max(1, fontScale), MOST_SCALE);

/** The days' words fit along the spine: about 0.6 of their size a letter. */
const LETTER = 0.6;

export function shelfLayout(books: readonly Pick<Book, 'number' | 'pages' | 'total' | 'late'>[], o: { width: number; height: number; fontScale: number; letters: number }): ShelfLayout {
  const n = books.length;
  const scale = scaled(o.fontScale);
  const shelves = shelvesFor(n, o.width, o.fontScale);
  const per = Math.ceil(n / shelves);
  const slot = n === 0 ? 0 : Math.min(WIDEST, o.width / per);
  const full = slot - BOOK_GAP;
  // Thinner when only part of the juz is memorized, but never too thin for its words.
  const thin = Math.min(full, THINNEST * scale - BOOK_GAP);
  const widthOf = (b: { pages: number; total: number }) => Math.max(thin, full * (0.5 + 0.5 * Math.min(1, b.pages / b.total)));
  const thinnest = Math.min(full, ...books.map(widthOf));
  const wide = thinnest >= 30 * scale;
  const number = tenth(Math.min((wide ? 17 : 12.5) * scale, thinnest * 0.72));
  const foot = number * 1.4 + (wide ? 12 * scale : 0) + 6;
  const head = (wide ? 22 : 32) * scale;
  // What the rows leave of the height, and never so little that the words don't fit.
  const wanted = tenth(Math.min((wide ? 22 : 15.5) * scale, thinnest * 0.9));
  const least = Math.max(SHORTEST, Math.ceil(foot + head + 6 + o.letters * LETTER * Math.min(wanted, 15.5 * scale)));
  const room = Math.floor(o.height / shelves) - BOARD - BETWEEN;
  const pull = Math.min(34, Math.max(14, Math.round(room * 0.12)));
  const book = Math.max(least, Math.min(TALLEST, room - pull));
  const days = tenth(Math.min(wanted, (book - foot - head - 6) / Math.max(1, o.letters * LETTER)));
  const step = pull + book + BOARD + BETWEEN;
  const rows: ShelfRow[] = [];
  for (let r = 0; r < shelves && n > 0; r++) {
    const row = books.slice(r * per, (r + 1) * per);
    // A shelf that isn't full stands in the middle, alone; with others, from their start.
    const from = shelves === 1 ? (o.width - slot * row.length) / 2 : (o.width - slot * per) / 2;
    rows.push({
      top: r * step,
      places: row.map((b, i) => ({
        juz: b.number,
        start: from + i * slot,
        slot,
        width: widthOf(b),
        pull: b.late > 0 ? pull : 0,
      })),
    });
  }
  return { rows, width: o.width, height: rows.length * step, book, pull, lift: Math.min(12, pull - 4), days, number, head, foot, wide };
}

/** The book a finger is on: over its whole place, from over where it is pulled out to to its board. Between two shelves, none. */
export function bookAt(rows: readonly ShelfRow[], step: number, x: number, y: number): number {
  'worklet';
  const row = rows[Math.floor(y / step)];
  if (row == null) return 0;
  for (const p of row.places) if (x >= p.start && x < p.start + p.slot) return p.juz;
  return 0;
}

/** From one shelf's top to the next. */
export const shelfStep = (l: Pick<ShelfLayout, 'pull' | 'book'>): number => l.pull + l.book + BOARD + BETWEEN;
