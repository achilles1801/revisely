import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { typeV2 } from '../../theme/v2';
import type { Mark } from '../../lib/reciteLive/contract';
import { markFill, shownGroup } from './markColours';
import { SmallPill } from './MarkParts';
import { START_TEXT } from '../../i18n/direction';

/** The button beside a card's title: Not a mistake on a take's mark, Clear now on a past one. */
export interface HeadButton {
  label: string;
  onPress: () => void;
  testID: string;
}

/** A mark's head on its card: what it is, where (`place`, when there is room for it), and its button. */
export function MarkHead({ mark, title, place, button }: { mark: Mark; title: string; place: string | null; button: HeadButton | null }) {
  const { palette } = useTheme();
  return (
    <View style={styles.head}>
      <View style={styles.headText}>
        <View style={styles.titleRow}>
          <View style={[styles.swatch, { backgroundColor: markFill(palette, mark) }]} testID={`mark-card-swatch-${shownGroup(mark)}`} />
          <Text style={[typeV2.name, START_TEXT, styles.title, { color: palette.text }]} maxFontSizeMultiplier={1.4}>
            {title}
          </Text>
        </View>
        {place ? (
          <Text style={[typeV2.meta, START_TEXT, { color: palette.secondary }]} maxFontSizeMultiplier={1.3} testID="mark-card-place">
            {place}
          </Text>
        ) : null}
      </View>
      {button ? <SmallPill {...button} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  headText: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { flexShrink: 1 },
  /** A flat swatch of the mark's colour beside its name (never a round mark). */
  swatch: { width: 12, height: 12, borderRadius: 3 },
});
