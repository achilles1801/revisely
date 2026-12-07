// Right and Wrong on a mark (RECITE-39, Revisely Dev's Testing): Majd's answer on the checker, for the model's truth set.
// One tap answers, a tap on the answer given takes it back. Labels only: the mark, the score and Recite's memory stay as
// they are ("Not a mistake" is still how a mark goes).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../v2/Text';
import { Tap } from '../v2/Tap';
import { useTheme } from '../../context/ThemeContext';
import type { Mark } from '../../lib/reciteLive/contract';
import { markTitle } from '../../lib/reciteLive/describe';
import type { MarkVerdict } from '../../lib/reciteMemory/truth';
import { t } from '../../i18n';

export function TruthPair({
  mark,
  verdict,
  onVerdict,
  testID = 'truth',
}: {
  mark: Mark;
  verdict: MarkVerdict | null;
  /** The answer, or null to take it back. */
  onVerdict: (v: MarkVerdict | null) => void;
  testID?: string;
}) {
  const { palette } = useTheme();
  const pill = (v: MarkVerdict) => {
    const on = verdict === v;
    const ink = on ? palette.sheet : palette.text;
    return (
      <Tap
        key={v}
        onPress={() => onVerdict(on ? null : v)}
        hitSlop={4}
        style={[styles.pill, { borderColor: on ? palette.text : palette.outline, backgroundColor: on ? palette.text : 'transparent' }]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={t(v === 'right' ? 'reciteLive.truth.rightLabel' : 'reciteLive.truth.wrongLabel', { title: markTitle(mark) })}
        testID={`${testID}-${v}`}
      >
        <Ionicons name={v === 'right' ? 'checkmark' : 'close'} size={15} color={ink} />
        <Text style={[styles.text, { color: ink }]} maxFontSizeMultiplier={1.3}>
          {t(v === 'right' ? 'reciteLive.truth.right' : 'reciteLive.truth.wrong')}
        </Text>
      </Tap>
    );
  };
  return (
    <View style={styles.row} testID={`${testID}-pair`}>
      {pill('right')}
      {pill('wrong')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1 },
  text: { fontSize: 14, fontWeight: '600' },
});
