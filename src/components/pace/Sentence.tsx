// Pace's sentence (ACT-63): its plain words, and the coloured ones that change what it says, each a word to tap. VoiceOver hears the whole
// sentence as one, with each coloured word as an action on it.

import React from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Text } from '../v2/Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { currentLanguage, t } from '../../i18n';
import { spokenLine, type Line, type Slot } from '../../lib/pace/words';
import { Tap } from '../v2/Tap';

const HINTS: Record<Slot, 'pace.thingHint' | 'pace.daysHint' | 'pace.periodHint' | 'pace.rateHint'> = { thing: 'pace.thingHint', days: 'pace.daysHint', period: 'pace.periodHint', rate: 'pace.rateHint' };

export function Sentence({ title, under, size, onSlot, testID = 'pace-words' }: { title: Line[]; under: Line[]; size: number; onSlot: (slot: Slot) => void; testID?: string }) {
  const { palette } = useTheme();
  const tall = currentLanguage() === 'ar' ? 1.4 : 1.22;
  const slots = [...title, ...under].flat().filter((p) => p.slot);
  const onAction = (e: AccessibilityActionEvent) => {
    const slot = slots.find((p) => p.slot === e.nativeEvent.actionName)?.slot;
    if (slot) onSlot(slot);
  };
  const line = (l: Line, i: number, big: boolean) => {
    const style = big ? { fontSize: size, lineHeight: Math.round(size * tall), fontWeight: '700' as const } : { fontSize: 17, lineHeight: 23 };
    return (
      <View key={i} style={styles.line} testID={`${testID}-${big ? 'title' : 'line'}-${i}`}>
        {l.map((p, k) =>
          p.slot ? (
            <Tap key={k} onPress={() => onSlot(p.slot!)} hitSlop={{ top: big ? 4 : 10, bottom: big ? 4 : 10, left: 4, right: 4 }} style={styles.word} testID={`${testID}-${p.slot}`}>
              <Text maxFontSizeMultiplier={1.4} style={[style, { color: palette.accentText }]}>
                {p.text}
              </Text>
              <Ionicons name="chevron-down" size={big ? Math.round(size * 0.6) : 15} color={palette.accentText} style={styles.chevron} />
            </Tap>
          ) : (
            <Text key={k} maxFontSizeMultiplier={1.4} style={[style, { color: big ? palette.text : palette.secondary }]}>
              {p.text}
            </Text>
          ),
        )}
      </View>
    );
  };
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={[title.map(spokenLine).join(' '), ...under.map(spokenLine)].join('. ')}
      accessibilityActions={slots.map((p) => ({ name: p.slot!, label: `${p.text.split(' ').join(' ')}: ${t(HINTS[p.slot!])}` }))}
      onAccessibilityAction={onAction}
      testID={testID}
    >
      {title.map((l, i) => line(l, i, true))}
      <View style={styles.under}>{under.map((l, i) => line(l, i, false))}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 5, alignItems: 'baseline' },
  word: { flexDirection: 'row', alignItems: 'center' },
  chevron: { marginStart: 1, marginTop: 2 },
  under: { paddingTop: 6 },
});
