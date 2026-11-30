// How large the phone draws a text size (lib/textScale, WORD-3). The numbers a phone gave are the Android 14 emulator's of E2E
// (run RUN, density 2.625), as its probe reported them.
import { PixelRatio, Platform } from 'react-native';
import { asksThePhone, drawnSize, lineHeightFor, PROBE_SIZES, setMeasuredTextScale } from '../textScale';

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
});
