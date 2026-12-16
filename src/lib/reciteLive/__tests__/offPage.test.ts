// A mistake marked on a page not on screen (RECITE-43): which marks say so in the bar, and what it says.

import type { Mark } from '../contract';
import { offPageArrivals, offPageLine } from '../offPage';

// Pages of 10 words: words 0–9 are page 1, 10–19 page 2.
const words = { pageOf: (w: number) => Math.floor(w / 10) + 1 };
const mark = (id: string, w: number, extra: Partial<Mark> = {}): Mark => ({ id, w, ayah: [1, 1], kind: 'word', sure: 'clear', ...extra });
const byId = (...ms: Mark[]) => Object.fromEntries(ms.map((m) => [m.id, m]));

describe('offPageArrivals', () => {
  it('takes a new mistake on another page, never one on the page shown', () => {
    const seen = new Set<string>();
    expect(offPageArrivals(seen, [mark('a', 8), mark('b', 12)], 2, words)).toEqual(['a']);
    expect([...seen].sort()).toEqual(['a', 'b']);
  });

  it('never takes a mark twice: one sent again, or one seen on screen before its page was left', () => {
    const seen = new Set<string>();
    offPageArrivals(seen, [mark('a', 8)], 1, words);
    // The page turned; the same mark comes again (a resume).
    expect(offPageArrivals(seen, [mark('a', 8)], 2, words)).toEqual([]);
  });

  it('takes only what sounds: never Not clear, a corrected word or a tajweed note', () => {
    const seen = new Set<string>();
    const quiet = [
      mark('u', 8, { kind: 'harakat', sure: 'likely' }),
      mark('c', 7, { corrected: true }),
      mark('t', 6, { kind: 'tajweed' }),
    ];
    expect(offPageArrivals(seen, quiet, 2, words)).toEqual([]);
    expect(offPageArrivals(seen, [mark('h', 5, { kind: 'harakat' }), mark('s', 4, { kind: 'skipped' })], 2, words)).toEqual(['h', 's']);
  });
});

describe('offPageLine', () => {
  it('names the newest mark’s page and how many are on it', () => {
    const marks = byId(mark('a', 8), mark('b', 9), mark('c', 25));
    expect(offPageLine(['a', 'b'], marks, 2, words)).toEqual({ mark: marks.b, page: 1, count: 2 });
    // A newer one on another page is the one named, counted alone.
    expect(offPageLine(['a', 'b', 'c'], marks, 2, words)).toEqual({ mark: marks.c, page: 3, count: 1 });
  });

  it('says nothing once its page is on screen', () => {
    const marks = byId(mark('a', 8));
    expect(offPageLine(['a'], marks, 1, words)).toBeNull();
  });

  it('drops a mark taken off, or corrected straight away', () => {
    expect(offPageLine(['a'], {}, 2, words)).toBeNull();
    expect(offPageLine(['a', 'b'], byId(mark('a', 8), mark('b', 9, { corrected: true })), 2, words)).toEqual({ mark: mark('a', 8), page: 1, count: 1 });
  });
});
