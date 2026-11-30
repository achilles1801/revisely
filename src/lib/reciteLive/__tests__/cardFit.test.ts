// [RECITE-37] A mark's card never covers the word it is about: every line of every page, on every phone, at any height.
import { pageLines } from '../../recite/pageLines';
import { PAGE_IMAGE_ASPECT } from '../../ayahBounds';
import { cardRoom, cardSizes, fitCard, FULL_FIT, placeCard, roomiest } from '../cardFit';

// The window, its insets, and the page as the reader lays it out on it (its width, and where its top is).
const PHONES = [
  { name: 'Pro Max', width: 440, height: 956, top: 62, bottom: 34 },
  { name: '16', width: 393, height: 852, top: 59, bottom: 34 },
  { name: '13 mini', width: 375, height: 812, top: 50, bottom: 34 },
  { name: 'SE', width: 375, height: 667, top: 20, bottom: 0 },
  { name: 'SE, zoomed', width: 320, height: 568, top: 20, bottom: 0 },
  { name: 'Pixel 6', width: 412, height: 915, top: 24, bottom: 24 },
  { name: 'a small Android', width: 360, height: 640, top: 24, bottom: 48 },
];
/** The take's bar and the gap under it (spacing.sm and the capsule). */
const BAR = 12 + 52;

const anchors = PHONES.map((p) => {
  const width = Math.min(p.width, (p.height - p.top - p.bottom - 44 - BAR - 12) * PAGE_IMAGE_ASPECT);
  const scale = width / 1024;
  const top = p.top + 44;
  return { ...p, at: (y0: number, y1: number) => ({ x: 100, y: top + y0 * scale, width: 60, height: (y1 - y0) * scale }) };
});

describe('[RECITE-37] where a mark’s card goes', () => {
  it('is under its word’s line or over it, never on it, and on the screen, whatever its height', () => {
    const bad: string[] = [];
    for (const phone of anchors) {
      for (const page of [1, 2, 3, 48, 297, 379, 585, 604]) {
        for (const l of pageLines(page)) {
          const word = phone.at(l.y0, l.y1);
          const room = cardRoom(word, phone, { top: phone.top, bottom: phone.bottom + BAR });
          for (const height of [140, 236, 280, 308, 340, 420, 620]) {
            const p = placeCard(height, room);
            const clear = p.top >= word.y + word.height + 7.9 || p.top + p.height <= word.y - 7.9;
            if (!clear) bad.push(`${phone.name} page ${page} line ${l.line} height ${height}: over its word`);
            if (p.top < phone.top || p.top + p.height > phone.height - phone.bottom - BAR) bad.push(`${phone.name} page ${page} line ${l.line} height ${height}: off the screen`);
            if (p.height > height) bad.push('taller than it wants');
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('is whole on a Pro Max, and on an SE at its smallest, for a wrong haraka on any line', () => {
    // As drawn: 308 at its fullest; an SE's is 222 (board B).
    for (const [name, height] of [['Pro Max', 308], ['SE', 222]] as const) {
      const phone = anchors.find((p) => p.name === name)!;
      for (const page of [3, 297, 379, 604]) {
        for (const l of pageLines(page)) {
          const room = cardRoom(phone.at(l.y0, l.y1), phone, { top: phone.top, bottom: phone.bottom + BAR });
          expect(roomiest(room)).toBeGreaterThanOrEqual(height);
        }
      }
    }
  });

  it('gives up its place’s line first, then grows smaller as it must, and no smaller than on an SE', () => {
    expect(fitCard(308, 320, 18, true)).toEqual(FULL_FIT);
    expect(fitCard(308, 308, 18, true)).toEqual(FULL_FIT);
    expect(fitCard(308, 295, 18, true)).toEqual({ k: 1, place: false });
    const some = fitCard(308, 260, 18, true);
    expect(some.place).toBe(false);
    expect(some.k).toBeGreaterThan(0);
    expect(some.k).toBeLessThan(1);
    // What it gives up is what it was over by: the card then fits.
    const strip = 100 - cardSizes(some.k).strip;
    expect(strip).toBeGreaterThan(0);
    expect(fitCard(308, 100, 18, true)).toEqual({ k: 0, place: false });
    expect(cardSizes(1)).toEqual({ strip: 100, zoom: 0.845, letter: 36, word: 30 });
    expect(cardSizes(0)).toEqual({ strip: 58, zoom: 0.4865, letter: 23, word: 23 });
  });
});
