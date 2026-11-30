import React from 'react';
import { StyleSheet, Text, useWindowDimensions, type StyleProp, type TextStyle } from 'react-native';
import { AMIRI_PAUSE_MARK_ABOVE, amiriRoom, arabicFullV2 } from '../../../theme/v2';
import { drawnArabic } from '../../../lib/recite/drawn';
import { drawnSize } from '../../../lib/textScale';

/** The room a pause mark needs above the first line, at this size and text scale, beyond what arabicFullV2's line gives. */
export function pauseMarkRoom(size: number, scale: number): number {
  const style = arabicFullV2(size);
  const letters = drawnSize(size, scale);
  const room = amiriRoom(letters, drawnSize(style.lineHeight as number, scale));
  return Math.max(0, Math.ceil(AMIRI_PAUSE_MARK_ABOVE * letters - room.above) + 1);
}

/** Whether a pause mark (waqf sign) is in the text. */
const hasPauseMark = (text: string): boolean => /[\u06D6-\u06DC]/.test(text);

/**
 * An ayah in Arabic with its pause marks: today's, on Home and the beginner's Home (HOME-7), and Learn's (BEGIN-7), without the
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
  accessibilityLabel,
  testID,
  children,
}: {
  text: string;
  size: number;
  style?: StyleProp<TextStyle>;
  space?: number;
  accessibilityLabel?: string;
  testID?: string;
  children?: React.ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  const room = hasPauseMark(text) ? pauseMarkRoom(size, fontScale) : 0;
  return (
    <Text
      style={[arabicFullV2(size), styles.text, style, { paddingTop: room, marginTop: -Math.min(room, space) }]}
      accessibilityLanguage="ar"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    >
      {children == null ? (
        drawnArabic(text)
      ) : (
        <>
          {drawnArabic(text)}
          {children}
        </>
      )}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { writingDirection: 'rtl' } });
