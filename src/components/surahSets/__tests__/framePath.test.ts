import { framePath } from '../SurahCard';

describe('[SEAL-2] a card’s gold frame', () => {
  it('starts at the middle of its top and runs clockwise, the same on every phone', () => {
    const { d, length } = framePath(200, 272);
    // From the top's middle to the right first, then down the right side.
    expect(d.startsWith('M100 8 H185 A7 7 0 0 1 192 15 V257')).toBe(true);
    // And ends where it began.
    expect(d.endsWith('H100')).toBe(true);
    // Its length: the straight sides and four quarter circles.
    expect(length).toBeCloseTo(2 * (184 + 256) - 56 + 2 * Math.PI * 7, 6);
  });

  it('a card too small for its corner keeps a frame', () => {
    const { length } = framePath(24, 30);
    expect(length).toBeGreaterThan(0);
  });
});
