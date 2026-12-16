// Sign-in B's error: the red "!" and its words, the icon level with the middle of the first line's capitals at every text size.
// The icon doesn't grow with the text, so where that middle is comes from the line as the phone laid it out
// (onTextLayout). Working it out from the style's line height doesn't do: on Android at font scale 2 it was 3.8 pt off.

import React, { useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../../../components/v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { typeV2 } from '../../../theme/v2';

const ICON = 18;

/** The middle of a laid-out line's capitals, from the top of its Text. */
export function capsMiddle(line: { y: number; ascender: number; capHeight: number }): number {
  return line.y + line.ascender - line.capHeight / 2;
}

export function ErrorLine({
  text,
  cap,
  label,
  style,
  testID,
  children,
}: {
  text: string;
  /** How far the words grow with the phone's text size. */
  cap: number;
  /** What VoiceOver reads, when it isn't the words alone. */
  label?: string;
  style?: StyleProp<ViewStyle>;
  /** The line; its words are `${testID}-text`, its icon `${testID}-icon`. */
  testID: string;
  /** After the words, on the same line (a way on). */
  children?: React.ReactNode;
}) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [middle, setMiddle] = useState<number | null>(null);
  // Until the line is laid out: the middle of the line the style asks for.
  const at = middle ?? ((typeV2.body.lineHeight as number) * Math.min(fontScale, cap)) / 2;
  return (
    <View
      style={[styles.line, style]}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={label}
      testID={testID}
    >
      <View style={{ marginTop: at - ICON / 2 }} testID={`${testID}-icon`}>
        <Ionicons name="alert-circle" size={ICON} color={palette.red} />
      </View>
      <Text
        style={[typeV2.body, styles.words, { color: palette.red }]}
        maxFontSizeMultiplier={cap}
        onTextLayout={(e) => {
          const first = e.nativeEvent.lines[0];
          if (first) setMiddle(capsMiddle(first));
        }}
        testID={`${testID}-text`}
      >
        {text}
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  words: { flex: 1 },
});
