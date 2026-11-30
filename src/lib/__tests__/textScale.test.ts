// What the phone does with a text size of its own (lib/textScale, WORD-3).
import { PixelRatio, Platform } from 'react-native';
import { losesAPixel } from '../textScale';
import { arabicForV2, arabicFullV2, arabicV2 } from '../../theme/v2';

const at = (os: string, fontScale: number, density: number) => {
  jest.replaceProperty(Platform, 'OS', os as never);
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(fontScale);
  jest.spyOn(PixelRatio, 'get').mockReturnValue(density);
};
afterEach(() => jest.restoreAllMocks());

// A text's end is floored to a pixel when its height is a whole number of them, and at three pixels a point a height past 512
// isn't exact: the last line then misses by a pixel and is drawn over the one before. A tenth of a point makes it round up.
describe('[WORD-3] on an iPhone at a text size of its own, Arabic’s height rounds up, so its last line always fits', () => {
  const styles = () => [arabicFullV2(16), arabicV2(16), arabicForV2('قُلْ', 16), arabicForV2('قل', 16)];

  it.each([
    ['ios', 3, 3.571],
    ['ios', 3, 1.118],
    ['ios', 3, 0.941],
  ])('%s at %s pixels a point and text ×%s: a tenth of a point under it, given back', (os, density, scale) => {
    at(os, scale, density);
    expect(losesAPixel()).toBe(true);
    for (const style of styles()) {
      expect(style.paddingBottom).toBeGreaterThan(0);
      // Never a whole number of pixels, whatever the phone's.
      expect((style.paddingBottom as number) * density).toBeLessThan(1);
      expect((style.marginBottom as number) + (style.paddingBottom as number)).toBe(0);
    }
  });

  it.each([
    ['ios', 3, 1],
    ['ios', 2, 3.571],
    ['android', 2.625, 2],
    ['android', 3, 2],
  ])('%s at %s pixels a point and text ×%s: as it always was', (os, density, scale) => {
    at(os, scale, density);
    expect(losesAPixel()).toBe(false);
    expect(arabicFullV2(16)).toEqual({ fontFamily: 'Amiri-Regular', fontSize: 16, lineHeight: 41 });
    expect(arabicV2(16)).toEqual({ fontFamily: 'Amiri-Regular', fontSize: 16, lineHeight: 30 });
  });
});
