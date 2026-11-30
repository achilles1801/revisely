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

/**
 * Today's ayah in Arabic, on Home and the beginner's Home (HOME-7): whole, with its pause marks, and without the small meem
 * an open tanween is written with (WORD-2). A Text draws only inside its own box and a mark reaches above arabicFullV2's
 * line, so the box grows upwards and an equal negative margin leaves everything where it was.
 */
export function AyahArabic({ text, size, style, testID }: { text: string; size: number; style?: StyleProp<TextStyle>; testID?: string }) {
  const { fontScale } = useWindowDimensions();
  const room = pauseMarkRoom(size, fontScale);
  return (
    <Text style={[arabicFullV2(size), styles.text, style, { paddingTop: room, marginTop: -room }]} accessibilityLanguage="ar" testID={testID}>
      {drawnArabic(text)}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { writingDirection: 'rtl' } });
