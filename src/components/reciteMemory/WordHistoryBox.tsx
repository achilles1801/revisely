import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { typeV2 } from '../../theme/v2';
import { Tap } from '../v2/Tap';
import { CLEAR_AFTER, type WordMemory } from '../../lib/reciteMemory/memory';
import { clearShort, wrongCount } from '../../lib/reciteMemory/describe';
import { t } from '../../i18n';
import { forwardIcon, START_TEXT } from '../../i18n/direction';

const first = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** What the box says: its height follows from it. */
export const historyWords = (memory: WordMemory, today: string | null) => ({ often: first(wrongCount(memory)), clears: clearShort(memory, today) });

/**
 * A past mistake's history on its card, as one more of the card's boxes (RMEM-3): how often the word went wrong and what clears
 * it, said as a box says what was heard, and where a box has its letter, a bar a right day (filled as they come). A touch
 * opens every take.
 */
export function WordHistoryBox({ memory, today, onSeeAll }: { memory: WordMemory; today: string | null; onSeeAll?: () => void }) {
  const { palette } = useTheme();
  const { often, clears } = historyWords(memory, today);
  const filled = memory.open ? CLEAR_AFTER - memory.needed : CLEAR_AFTER;
  const inside = (
    <>
      <View style={styles.words}>
        <Text style={[typeV2.meta, START_TEXT, { color: palette.secondary }]} maxFontSizeMultiplier={1.2} testID="past-card-often">
          {often}
        </Text>
        <Text style={[typeV2.name, START_TEXT, { color: palette.text }]} maxFontSizeMultiplier={1.15} testID="past-card-clears">
          {clears}
        </Text>
      </View>
      <View style={styles.bars} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {Array.from({ length: CLEAR_AFTER }, (_, i) => (
          <View key={i} style={[styles.bar, { backgroundColor: i < filled ? palette.text : palette.outline }]} testID={i < filled ? 'past-card-day-done' : 'past-card-day'} />
        ))}
      </View>
    </>
  );
  const box = [styles.box, { backgroundColor: palette.fill }];
  if (!onSeeAll) {
    return (
      <View style={box} accessible accessibilityLabel={`${often}. ${clears}`} testID="past-card-history">
        {inside}
      </View>
    );
  }
  return (
    <Tap
      onPress={onSeeAll}
      style={box}
      accessibilityRole="button"
      accessibilityLabel={`${often}. ${clears}. ${t('reciteMemory.card.seeAllLabel')}`}
      testID="past-card-see-all"
    >
      {inside}
      <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, marginTop: 8, paddingStart: 12, paddingEnd: 10, paddingVertical: 6, minHeight: 48 },
  words: { flex: 1, minWidth: 0 },
  bars: { flexDirection: 'row', gap: 3 },
  bar: { width: 18, height: 5, borderRadius: 3 },
});
