// What Coverage's page (ACT-60) and Pace's (ACT-63) are made of: the words at the top, the one action, and the bar over them.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { currentLanguage } from '../../i18n';
import { spokenText } from '../../lib/passages';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';

/** The top bar over it (v2/TopBar). */
export const BAR = 48;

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

export function Words({ words, size, testID }: { words: { title: string; lines: readonly string[] }; size: number; testID: string }) {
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
