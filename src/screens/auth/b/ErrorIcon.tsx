// The red "!" before an error on sign-in B, level with the middle of the words' first line at every text size (Nov 29 2026:
// at Android's largest it sat above them). The icon doesn't grow with the text, so its box is as tall as that line.

import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { typeV2 } from '../../../theme/v2';

/** `cap`: the words' own maxFontSizeMultiplier (they are typeV2.body). */
export function ErrorIcon({ cap, testID }: { cap: number; testID?: string }) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View style={[styles.box, { height: (typeV2.body.lineHeight as number) * Math.min(fontScale, cap) }]} testID={testID}>
      <Ionicons name="alert-circle" size={18} color={palette.red} />
    </View>
  );
}

const styles = StyleSheet.create({ box: { justifyContent: 'center' } });
