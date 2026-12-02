// What Coverage's page (ACT-60) and the time tab (ACT-59) are both made of: the words, the one action, and a drawing's room.

import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { currentLanguage } from '../../i18n';
import { spokenText } from '../../lib/passages';
import { useRevoFootprint } from '../../lib/revo/presence';
import { sunBox } from '../../lib/sunView';
import type { SunWords } from '../../lib/sunWords';
import { useTabBarFootprint } from '../../navigation/TabBar';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';

/** The top bar over it (v2/TopBar). */
export const BAR = 48;

export interface SunRoom {
  box: number;
  fontScale: number;
  small: boolean;
  title: number;
  /** From the bar at the top to the tab bar, and Revo's part of it. */
  height: number;
  revo: number;
}

/** The box's side on this screen: between the bar at the top and what is at the bottom (the tab bar, Revo's button). */
export function useSunRoom(action: boolean): SunRoom {
  const { width, height, fontScale } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const revo = useRevoFootprint();
  const page = height - top - BAR - useTabBarFootprint();
  return {
    box: sunBox({ width, height: page - revo, fontScale, action }),
    fontScale,
    small: width < 400,
    // A name is one piece ("Al-Mumtahanah"): at 27 and the largest text it is wider than a zoomed SE.
    title: width >= 400 ? 30 : width >= 360 ? 27 : 24,
    height: page,
    revo,
  };
}

/** The solid pill (v2/PillButton's look), whose words go on to a second line where a small phone's text is large: never cut. */
export function Action({ label, onPress, side, testID }: { label: string; onPress: () => void; side: number; testID: string }) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.pill, { backgroundColor: palette.primary, paddingHorizontal: side }]}
      testID={testID}
    >
      <ChromeText style={[typeV2.button, styles.pillText, { color: palette.onPrimary }]}>{label}</ChromeText>
    </Tap>
  );
}

export function Words({ words, size, testID }: { words: Pick<SunWords, 'title' | 'lines'>; size: number; testID: string }) {
  const { palette } = useTheme();
  // Arabic's letters and marks are taller than a line of 1.2 (WORD-3).
  const arabic = currentLanguage() === 'ar';
  const tall = arabic ? 1.4 : 1.2;
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={spokenText([words.title, ...words.lines].join('. ').replace(/\.\./g, '.'))}
      testID={testID}
    >
      <ChromeText
        style={[
          styles.title,
          {
            color: palette.text,
            fontSize: size,
            lineHeight: Math.round(size * tall),
            letterSpacing: arabic ? 0 : -0.5,
          },
        ]}
      >
        {words.title}
      </ChromeText>
      {words.lines.map((line, i) => (
        <ChromeText key={i} style={[styles.line, i === 0 && styles.lineFirst, { color: palette.secondary }]} testID={`${testID}-line-${i}`}>
          {line}
        </ChromeText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { textAlign: 'center', fontWeight: '700' },
  line: { textAlign: 'center', fontSize: 17, lineHeight: 22 },
  lineFirst: { paddingTop: 3 },
  pill: {
    minHeight: 48,
    borderRadius: 24,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    maxWidth: '100%',
  },
  pillText: { textAlign: 'center' },
});
