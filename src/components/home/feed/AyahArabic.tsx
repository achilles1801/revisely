import React from 'react';
import { PixelRatio, Platform, StyleSheet, Text, useWindowDimensions, type StyleProp, type TextStyle } from 'react-native';
import { AMIRI_PAUSE_MARK_ABOVE, AMIRI_SIDE_INK, amiriRoom, arabicFullV2 } from '../../../theme/v2';
import { drawnArabic } from '../../../lib/recite/drawn';
import { drawnSize } from '../../../lib/textScale';

/**
 * The size the letters are drawn at: the phone's text size, as far as the Text's cap. Android draws them in whole pixels,
 * rounded up (as lineHeightFor counts them): at the cap, 33 × 1.6 = 52.8 is drawn as 53.33 at density 1.5, and a pause mark
 * reckoned from 52.8 lost its top 0.4 (WORD-3).
 */
const lettersAt = (size: number, scale: number, max = Infinity): number => {
  const letters = Math.min(drawnSize(size, scale), size * max);
  if (Platform.OS !== 'android') return letters;
  const density = PixelRatio.get();
  return Math.ceil(letters * density - 1e-6) / density;
};

/**
 * The room the ink past a line's two ends needs at each side: a mark over a narrow first letter, a last letter's tail. None on
 * Android, whose TextView draws nothing over its side padding (TextView.onDraw's clip), and where a padding in whole pixels
 * changed where a line broke (98:7, Nov 30 2026).
 */
export function sideRoom(size: number, scale: number, max?: number): number {
  if (Platform.OS !== 'ios') return 0;
  return Math.ceil(Math.max(AMIRI_SIDE_INK.start, AMIRI_SIDE_INK.end) * lettersAt(size, scale, max)) + 1;
}

/**
 * The room a pause mark needs above the first line, at this size and text scale, beyond what arabicFullV2's line gives. `max`: the
 * Text's maxFontSizeMultiplier. iOS stops the letters and the line there; Android the letters alone (React Native 0.81).
 */
export function pauseMarkRoom(size: number, scale: number, max?: number): number {
  const style = arabicFullV2(size, max);
  const line = style.lineHeight as number;
  const letters = lettersAt(size, scale, max);
  const stop = max ?? Infinity;
  const drawn = Platform.OS === 'ios' ? line * Math.min(scale, stop) : drawnSize(line, scale);
  const room = amiriRoom(letters, drawn);
  return Math.max(0, Math.ceil(AMIRI_PAUSE_MARK_ABOVE * letters - room.above) + 1);
}

/**
 * Each pause mark held to its word: some texts have an ordinary space before it (the verse sheet's edition), and where a line
 * ended there the mark began the next one, with no letter to stand on, and wasn't drawn (found Nov 30 2026, 67:3). Two on one
 * word (36:52) stand apart, as on the page: a mark is wider than the space it stands on, and the second was drawn over the first.
 */
export const heldMarks = (text: string): string =>
  text.replace(/ +(?=[\u06D6-\u06DC])/g, '\u00a0').replace(/([\u06D6-\u06DC])\u00a0(?=[\u06D6-\u06DC])/g, '$1\u00a0\u00a0');

/**
 * The room an ayah's own Text has for the ink past its lines (WORD-3): above the first when the text has a pause mark, at most
 * `space` of it over what is above, and at both sides.
 */
export function ayahRoom(text: string, size: number, scale: number, max?: number, space = Infinity): StyleProp<TextStyle> {
  const room = hasPauseMark(text) ? pauseMarkRoom(size, scale, max) : 0;
  const side = sideRoom(size, scale, max);
  return [{ paddingTop: room, marginTop: -Math.min(room, space) }, side > 0 && { paddingHorizontal: side, marginHorizontal: -side }];
}

/** Whether a pause mark (waqf sign) is in the text. */
const hasPauseMark = (text: string): boolean => /[\u06D6-\u06DC]/.test(text);

/**
 * An ayah in Arabic with its pause marks: today's, on Home and the beginner's Home (HOME-7), Learn's (BEGIN-7) and the verse sheet's, without the
 * small meem an open tanween is written with (WORD-2). A Text draws only inside its own box and a mark reaches above
 * arabicFullV2's line, so with one the box grows upwards and an equal negative margin leaves everything where it was; at most
 * `space` of it (the room its card has above), so that a mark never leaves its card, and by the rest the ayah moves down.
 * `children` end the line (Learn's ayah number).
 */
export function AyahArabic({
  text,
  size,
  style,
  space = Infinity,
  max,
  accessibilityLabel,
  testID,
  children,
}: {
  text: string;
  size: number;
  style?: StyleProp<TextStyle>;
  space?: number;
  /** As far as it grows with the text size (maxFontSizeMultiplier). */
  max?: number;
  accessibilityLabel?: string;
  testID?: string;
  children?: React.ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  return (
    <Text
      style={[
        arabicFullV2(size, max),
        styles.text,
        style,
        ayahRoom(text, size, fontScale, max, space),
      ]}
      maxFontSizeMultiplier={max}
      accessibilityLanguage="ar"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {children == null ? (
        drawnArabic(heldMarks(text))
      ) : (
        <>
          {drawnArabic(heldMarks(text))}
          {children}
        </>
      )}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { writingDirection: 'rtl' } });
