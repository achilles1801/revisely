// The shelf's books (ACT-60): their words read on every cloth, in every accent, and a late one's edge shows on both grounds.
import { ACCENTS, bookCloth, bookInk, mixColors, paletteV2, shelfV2 } from '../../theme/v2';

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

describe.each(ACCENTS)('%s', (accent) => {
  const tokens = shelfV2(accent);
  it('the words on a book are 4.5:1 on every cloth, from today’s to the oldest, and on a late one', () => {
    for (let i = 0; i <= 200; i++) {
      const cloth = bookCloth(tokens, i / 200);
      expect(contrast(cloth, bookInk(tokens, cloth))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(tokens.late, bookInk(tokens, tokens.late))).toBeGreaterThanOrEqual(7);
  });
  it.each([true, false])(
    'a late book’s edge is 3:1 on the ground (dark: %s), and a book is told from the ground until it is late',
    (dark) => {
      const { bg } = paletteV2(dark, accent);
      expect(contrast(tokens.rim, bg)).toBeGreaterThanOrEqual(3);
      for (let i = 0; i <= 20; i++) expect(contrast(bookCloth(tokens, i / 20), bg)).toBeGreaterThanOrEqual(1.5);
    },
  );
  it('the light goes one way: each day it waits it is darker', () => {
    const steps = Array.from({ length: 21 }, (_, i) => luminance(bookCloth(tokens, 1 - i / 20)));
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1]);
    expect(luminance(tokens.late)).toBeLessThan(steps[20]);
    expect(bookCloth(tokens, 1)).toBe(mixColors(tokens.fresh, tokens.mid, 0));
  });
});
