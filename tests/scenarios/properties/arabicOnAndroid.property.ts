// Arabic is never cut (BEHAVIOUR.md WORD-3): whatever the size, its cap and the way the phone scales text, the line the app
// gives holds Amiri's ink above and below as the phone draws both. The phones here scale as Android 14 and later do (small
// text more than large, never less than its own size), each with numbers of its own, or by one number as everything else does.
import fc from 'fast-check';
import { PixelRatio, Platform } from 'react-native';
import { PROBE_SIZES, setMeasuredTextScale } from '../../../src/lib/textScale';
import { AMIRI_INK, AMIRI_NAME_INK, AMIRI_PAUSE_MARK_ABOVE, amiriRoom, arabicFullV2, arabicV2 } from '../../../src/theme/v2';
import { pauseMarkRoom } from '../../../src/components/home/feed/AyahArabic';
import { runs } from './fixtures';

const DENSITIES = [1.5, 2, 2.625, 3, 3.5];
/** As React Native draws both a font's size and a line (TextAttributeProps, CustomLineHeightSpan): whole pixels, rounded up. */
const px = (dp: number, density: number) => Math.ceil(dp * density - 1e-6) / density;

/** A phone: its text scale, its density, and how it draws a size. */
interface Phone {
  fontScale: number;
  density: number;
  draw: (sp: number) => number;
}
const linear = fc.record({ fontScale: fc.constantFrom(0.85, 1, 1.15, 1.3, 1.5, 1.8, 2), density: fc.constantFrom(...DENSITIES) }).map(
  ({ fontScale, density }): Phone => ({ fontScale, density, draw: (sp) => px(sp * fontScale, density) }),
);
// Scaled in full up to a knee, then less and less, down to a size that isn't scaled at all (Android's is 100).
function bent({ fontScale, density, knee, end }: { fontScale: number; density: number; knee: number; end: number }): Phone {
  const at = (sp: number) => (sp <= knee ? sp * fontScale : sp >= end ? sp : knee * fontScale + ((sp - knee) * (end - knee * fontScale)) / (end - knee));
  return { fontScale, density, draw: (sp) => px(Math.max(sp, at(sp)), density) };
}
const nonLinear = fc
  .record({ fontScale: fc.constantFrom(1.15, 1.3, 1.5, 1.8, 2), density: fc.constantFrom(...DENSITIES), knee: fc.integer({ min: 8, max: 24 }), end: fc.integer({ min: 60, max: 140 }) })
  .map(bent);

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => {
  setMeasuredTextScale(null);
  jest.restoreAllMocks();
});

function on(phone: Phone) {
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(phone.fontScale);
  jest.spyOn(PixelRatio, 'get').mockReturnValue(phone.density);
  setMeasuredTextScale(PROBE_SIZES.map((sp): [number, number] => [sp, phone.draw(sp)]), phone.fontScale, phone.density);
}

const phones = fc.oneof(linear, nonLinear);
const sizes = fc.integer({ min: 12, max: 88 });
const caps = fc.constantFrom(undefined, 1, 1.15, 1.2, 1.3, 1.4, 1.6, 2);

it('[WORD-3] the line drawn holds every haraka and every tail of the letters drawn, on any phone, at any size and cap', () => {
  fc.assert(
    fc.property(phones, sizes, caps, (phone, size, cap) => {
      on(phone);
      for (const [style, ink] of [
        [arabicFullV2(size, cap), AMIRI_INK],
        [arabicV2(size, cap), AMIRI_NAME_INK],
      ] as const) {
        // The letters stop growing at the cap; the line doesn't (React Native 0.81).
        const letters = Math.min(phone.draw(size), cap ? px(size * cap, phone.density) : Infinity);
        const room = amiriRoom(letters, phone.draw(style.lineHeight as number));
        // Half a pixel either way: the phone's letters and line are each whole pixels.
        expect(room.above + 0.5 / phone.density).toBeGreaterThanOrEqual(ink.above * letters);
        expect(room.below + 0.5 / phone.density).toBeGreaterThanOrEqual(ink.below * letters);
      }
    }),
    { numRuns: runs(400) },
  );
});

it('[WORD-3] the room above a pause mark holds it, on any phone', () => {
  fc.assert(
    fc.property(phones, fc.integer({ min: 14, max: 34 }), caps, (phone, size, cap) => {
      on(phone);
      const letters = Math.min(phone.draw(size), cap ? px(size * cap, phone.density) : Infinity);
      const room = amiriRoom(letters, phone.draw(arabicFullV2(size, cap).lineHeight as number));
      expect(room.above + pauseMarkRoom(size, phone.fontScale, cap) + 0.5 / phone.density).toBeGreaterThanOrEqual(AMIRI_PAUSE_MARK_ABOVE * letters);
    }),
    { numRuns: runs(200) },
  );
});

it('[WORD-3] at the normal size, where sizes scale by one number, and on iOS, the line is as it always was', () => {
  const before = (size: number, cap?: number) => {
    setMeasuredTextScale(null);
    return lines(size, cap);
  };
  const lines = (size: number, cap?: number) => [arabicFullV2(size, cap), arabicV2(size, cap)].map((s) => [s.fontSize, s.lineHeight]);
  fc.assert(
    fc.property(linear, sizes, caps, (phone, size, cap) => {
      const was = before(size);
      on(phone);
      expect(lines(size, cap)).toEqual(was);
    }),
    { numRuns: runs(200) },
  );
  jest.replaceProperty(Platform, 'OS', 'ios');
  fc.assert(
    fc.property(nonLinear, sizes, caps, (phone, size, cap) => {
      const was = before(size);
      on(phone);
      expect(lines(size, cap)).toEqual(was);
    }),
    { numRuns: runs(100) },
  );
});

it('[WORD-3] a line takes no more room than its letters need, or than it always took', () => {
  fc.assert(
    fc.property(nonLinear, sizes, caps, (phone, size, cap) => {
      setMeasuredTextScale(null);
      const was = arabicFullV2(size).lineHeight as number;
      on(phone);
      const line = arabicFullV2(size, cap).lineHeight as number;
      const letters = Math.min(phone.draw(size), cap ? px(size * cap, phone.density) : Infinity);
      const need = (was / size) * letters;
      // Over what its letters need: a point for a line as a whole number, a pixel since a line is drawn in whole ones, and where
      // the phone wasn't asked about this very size, the pixel its letters are known to, in the line it makes. (It was two points
      // and no pixel: 68 pt letters on a phone at 1.5 pixels a point passed it by a thirtieth of one, in 1 of 60,000 cases.)
      const pixel = 1 / phone.density;
      const known = PROBE_SIZES.includes(size) ? 0 : (was / size) * pixel;
      expect(phone.draw(line)).toBeLessThanOrEqual(Math.max(phone.draw(was), need + phone.fontScale + pixel + known) + 1e-9);
    }),
    { numRuns: runs(300), examples: [[bent({ fontScale: 1.15, density: 1.5, knee: 8, end: 67 }), 68, undefined]] },
  );
});
