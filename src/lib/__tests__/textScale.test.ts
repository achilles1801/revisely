// How large the phone draws a text size (lib/textScale, WORD-3). The numbers a phone gave are the Android 14 emulator's of E2E
// (run RUN, density 2.625), as its probe reported them.
import { PixelRatio, Platform } from 'react-native';
import { asksThePhone, drawnSize, lineHeightFor, PROBE_SIZES, setMeasuredTextScale } from '../textScale';
import { arabicForV2, arabicFullV2, arabicV2 } from '../../theme/v2';

describe('[WORD-3] how the phone scales text', () => {
  const at = (os: string, fontScale: number) => {
    jest.replaceProperty(Platform, 'OS', os as never);
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(fontScale);
    jest.spyOn(PixelRatio, 'get').mockReturnValue(2.625);
  };
  afterEach(() => {
    setMeasuredTextScale(null);
    jest.restoreAllMocks();
  });
  /** Half of each point over 20, a line under it: small text in full. */
  const phone = (sp: number) => (sp <= 20 ? sp * 2 : 40 + (sp - 20) / 2);
  const samples = PROBE_SIZES.map((sp): [number, number] => [sp, phone(sp)]);

  it('only Android at a text size other than the normal one is asked', () => {
    at('ios', 2);
    expect(asksThePhone()).toBe(false);
    at('android', 1);
    expect(asksThePhone()).toBe(false);
    at('android', 1.15);
    expect(asksThePhone()).toBe(true);
    at('android', 0.85);
    expect(asksThePhone()).toBe(true);
  });

  it('a size is drawn as the phone said, between two sizes it was asked about too', () => {
    at('android', 2);
    setMeasuredTextScale(samples);
    expect(drawnSize(20, 2)).toBe(40);
    expect(drawnSize(28, 2)).toBe(44);
    expect(drawnSize(27, 2)).toBeCloseTo(43.5, 5);
  });

  it('a phone that scales by one number, to the pixel, is as one not asked; so is a text scale it wasn’t asked at', () => {
    at('android', 1.3);
    setMeasuredTextScale(PROBE_SIZES.map((sp): [number, number] => [sp, Math.ceil(sp * 1.3 * 2.625) / 2.625]));
    expect(drawnSize(20, 1.3)).toBe(26);
    expect(lineHeightFor(20, 2.512)).toBe(51);
    at('android', 2);
    setMeasuredTextScale(samples);
    at('android', 1.5);
    expect(drawnSize(20, 1.5)).toBe(30);
    expect(lineHeightFor(20, 2.512)).toBe(51);
  });

  it('a line too short against its letters is the one that comes out right, and one long enough stays', () => {
    at('android', 2);
    setMeasuredTextScale(samples);
    // 20 is drawn at 40, its line needs 100.5: the line written as 141 is drawn at 100.5.
    expect(lineHeightFor(20, 2.512)).toBe(141);
    expect(phone(141)).toBeGreaterThanOrEqual(100.48);
    // Letters that stop at 1 need 50.2, which 51's 55.5 already holds.
    expect(lineHeightFor(20, 2.512, 1)).toBe(51);
  });

  it('a phone that couldn’t be asked keeps the line it had', () => {
    at('android', 2);
    setMeasuredTextScale(null);
    expect(lineHeightFor(20, 2.512)).toBe(51);
    setMeasuredTextScale([]);
    expect(lineHeightFor(20, 2.512)).toBe(51);
  });

  // A text's end is floored to a pixel when its height is a whole number of them, and at three pixels a point a height past 512
  // isn't exact: the last line then misses by a pixel and is drawn over the one before. A tenth of a point makes it round up.
  it('[WORD-3] on an iPhone at a text size of its own, Arabic’s height rounds up, so its last line always fits; nowhere else', () => {
    const styles = () => [arabicFullV2(16), arabicV2(16), arabicForV2('قُلْ', 16)];
    const up = { paddingBottom: 0.1, marginBottom: -0.1 };
    for (const [os, density, scale, rounds] of [
      ['ios', 3, 3.571, true],
      ['ios', 3, 1.118, true],
      ['ios', 3, 1, false],
      ['ios', 2, 3.571, false],
      ['android', 2.625, 2, false],
    ] as const) {
      at(os, scale);
      (PixelRatio.get as jest.Mock).mockReturnValue(density);
      for (const style of styles()) {
        if (rounds) expect(style).toMatchObject(up);
        else expect([style.paddingBottom, style.marginBottom]).toEqual([undefined, undefined]);
      }
      jest.restoreAllMocks();
    }
  });
});
