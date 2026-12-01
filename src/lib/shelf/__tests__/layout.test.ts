// Where each book stands (ACT-60): on every phone, at every text size, with any number of books, none is over another, all of them
// are on a shelf, and no word on one is cut or smaller than it can be read.
import { textWidth } from '../../../../jest/textWidth';
import { BOARD, BETWEEN, bookAt, BOOK_GAP, shelfLayout, shelfStep, shelvesFor, type ShelfLayout } from '../layout';

// A zoomed SE, an SE, an iPhone, a Pro Max, an iPad's reader column; the room the page has between its words and its foot.
const PHONES = [
  { width: 304, height: 190 },
  { width: 359, height: 250 },
  { width: 386, height: 380 },
  { width: 424, height: 470 },
];
const SCALES = [1, 1.2, 1.4, 3];
const COUNTS = [1, 2, 3, 5, 9, 10, 14, 15, 16, 17, 22, 29, 30];
const books = (n: number, o: { late?: (i: number) => boolean; pages?: (i: number) => number } = {}) =>
  Array.from({ length: n }, (_, i) => ({ number: i + 1, pages: o.pages?.(i) ?? 20, total: 20, late: o.late?.(i) ? 3 : 0 }));
const each = (check: (l: ShelfLayout, n: number, scale: number, width: number) => void, o: Parameters<typeof books>[1] = {}) => {
  for (const { width, height } of PHONES)
    for (const fontScale of SCALES) for (const n of COUNTS) check(shelfLayout(books(n, o), { width, height, fontScale, letters: 8 }), n, Math.min(fontScale, 1.4), width);
};

it('every juz is on a shelf, once, in order, inside the shelf, none over another', () => {
  each((l, n, _s, width) => {
    const all = l.rows.flatMap((r) => r.places);
    expect(all.map((p) => p.juz)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    for (const { places } of l.rows) {
      places.forEach((p, i) => {
        expect(p.width).toBeLessThanOrEqual(p.slot - BOOK_GAP + 1e-6);
        expect(p.start).toBeGreaterThanOrEqual(-1e-6);
        expect(p.start + p.slot).toBeLessThanOrEqual(width + 1e-6);
        if (i > 0) expect(p.start).toBeCloseTo(places[i - 1].start + places[i - 1].slot, 6);
      });
    }
  });
});

it('the words along a spine are whole, and read: 14 points at least at the usual size, however many books', () => {
  each((l, _n, scale) => {
    expect(l.days).toBeGreaterThanOrEqual(Math.min(14, 14 * scale) - 0.01);
    const room = l.book - l.head - l.number * 1.4 - 6 - (l.wide ? 12 * scale : 0);
    for (const word of ['365 days', '22 days', 'not yet', 'today']) expect(textWidth(word, 'figure@16') * (l.days / 16)).toBeLessThanOrEqual(room);
  });
});

it('the thinnest book has its juz across it and its days along it, and a part of a juz is no thinner than that', () => {
  each(
    (l) => {
      const thinnest = Math.min(...l.rows.flatMap((r) => r.places.map((p) => p.width)));
      expect(textWidth('30', 'figure@16') * (l.number / 16)).toBeLessThanOrEqual(thinnest);
      // From a letter's top to its tail: 0.94 of its size.
      expect(l.days * 0.94).toBeLessThanOrEqual(thinnest);
    },
    { pages: (i) => (i % 2 ? 1 : 20) },
  );
});

it('a part of a juz is a thinner book, and a whole one is the widest', () => {
  const [a, b, c] = shelfLayout(books(3, { pages: (i) => [20, 10, 1][i] }), { width: 424, height: 470, fontScale: 1, letters: 7 }).rows[0].places;
  expect(a.width).toBeGreaterThan(b.width);
  expect(b.width).toBeGreaterThan(c.width);
});

it('a late one is pulled out, and stays under the shelf over it', () => {
  each(
    (l) => {
      for (const p of l.rows.flatMap((r) => r.places)) expect(p.pull).toBe(p.juz % 3 === 1 ? l.pull : 0);
      expect(l.pull).toBeGreaterThanOrEqual(16);
      expect(l.lift).toBeLessThan(l.pull);
      l.rows.forEach((r, i) => expect(r.top).toBe(i * (l.pull + l.book + BOARD + BETWEEN)));
    },
    { late: (i) => i % 3 === 0 },
  );
});

it('few stand on one shelf, in its middle; thirty on a Pro Max on two, and on a zoomed SE with large text on more', () => {
  expect(shelvesFor(9, 424, 1)).toBe(1);
  expect(shelvesFor(30, 424, 1)).toBe(2);
  expect(shelvesFor(30, 359, 1)).toBe(2);
  expect(shelvesFor(30, 304, 1)).toBe(2);
  expect(shelvesFor(30, 304, 1.4)).toBe(3);
  const one = shelfLayout(books(1), { width: 424, height: 470, fontScale: 1, letters: 5 }).rows[0].places[0];
  expect(one.start + one.slot / 2).toBe(212);
  expect(shelfLayout([], { width: 424, height: 470, fontScale: 1, letters: 5 })).toMatchObject({ rows: [], height: 0 });
});

it('a finger anywhere on a book’s place, pulled out or not, is on it; past the last, on none', () => {
  each((l, n) => {
    const step = shelfStep(l);
    for (const row of l.rows)
      for (const p of row.places)
        for (const y of [row.top + 1, row.top + l.pull + l.book / 2, row.top + step - 1]) {
          expect(bookAt(l.rows, step, p.start + 0.5, y)).toBe(p.juz);
          expect(bookAt(l.rows, step, p.start + p.slot - 0.5, y)).toBe(p.juz);
        }
    expect(bookAt(l.rows, step, -4, 10)).toBe(0);
    expect(bookAt(l.rows, step, 10, l.height + 5)).toBe(0);
    expect(n).toBeGreaterThan(0);
  });
});
