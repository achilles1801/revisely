import React from 'react';
import { StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from 'react-native';

/** Chrome's text stops growing at 1.4 times, as headers and menu rows do (TEXT-1). */
export const CHROME_SCALE = 1.4;
/** Above this text size a row's value goes under its name, and lines that keep to one wrap (TEXT-1; Settings' rows too, SET-6). */
export const LARGE_TEXT_FROM = 1.35;

/** Whether the text is large enough for a row's value to go under its name (TEXT-1). */
export function useLargeText(): boolean {
  return useWindowDimensions().fontScale > LARGE_TEXT_FROM;
}

/**
 * A name and its value: at the line's two ends where both fit, else the value under the name, from its start. Neither is cut
 * for the other (TEXT-1; the redesign audit's board 16: "Rec… Al-H…", "R… 18 of 20").
 */
export function NameValue({ children, gap = 8, style, testID }: { children: React.ReactNode; gap?: number; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View style={[styles.pair, { columnGap: gap }, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between' },
});
