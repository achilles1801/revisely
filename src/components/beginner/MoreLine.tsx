import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { NBSP } from '../../lib/passages';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { SURAH_ROW_MAX_SCALE } from './ShortSurahList';
import { between } from '../../i18n';

/** A phrase held together: its spaces no-break, so a line never breaks inside it. */
export const held = (phrase: string): string => phrase.split(' ').join(NBSP);

/**
 * The line under the beginner's list (BEGIN-1, BEGIN-9), one button to the classic picker: what's chosen ("4 surahs
 * chosen ·") or "Know another surah?", then the action ("Choose another", "Choose from all 114"). Each phrase stays whole;
 * the line breaks only between them, so at the largest text the action takes the second line (before, "4 surahs" /
 * "chosen · Choose another" split the count). The theme's colour is on the whole line, the dot included (in dark it was
 * drawn black on black).
 */
export function MoreLine({ lead, action, strong, onPress }: { lead: string; action: string; strong: boolean; onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${lead} ${action}`}
      accessibilityLiveRegion="polite"
      style={styles.more}
      testID="beginner-more"
    >
      <Text
        style={[typeV2.body, styles.center, { color: strong ? palette.text : palette.secondary }]}
        maxFontSizeMultiplier={SURAH_ROW_MAX_SCALE}
        testID="beginner-more-line"
      >
        <Text testID="beginner-surahs-summary">{held(lead)}</Text>
        {/* The one place the line may break: after the dot (or the question). */}
        {strong ? between('heldBefore') : ' '}
        <Text style={[styles.action, { color: palette.accentText }]} testID="beginner-more-action">
          {held(action)}
        </Text>
      </Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  more: { alignSelf: 'stretch', minHeight: 44, justifyContent: 'center' },
  action: { fontWeight: '600' },
});
