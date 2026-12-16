// A timer run in a revision, as its row in the day (ACT-64, Revisely Dev; Majd, Dec 5 2026: "aside from not even seeing the timed
// session, i don't believe there's a way to edit it either"): its minutes, to edit, and Delete. The revision's minutes change with it
// (lib/offline/ops applySessionTimed).

import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import type { TimedSitting } from '../../types/firestore';
import { typeV2 } from '../../theme/v2';
import { between, formatTime, t } from '../../i18n';
import { Sheet } from '../v2/Sheet';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';

/** A timer's longest (firestore.rules: a day). */
const MAX_MINUTES = 1440;
/** Its lines are a sheet's rows and button: they stop growing here, as other sheets' do (SHEET-3). */
const CHROME = 1.4;

export function TimedSittingSheet({
  sitting,
  onClose,
  onSave,
  onDelete,
}: {
  sitting: TimedSitting | null;
  onClose: () => void;
  onSave: (sitting: TimedSitting, minutes: number) => void;
  onDelete: (sitting: TimedSitting) => void;
}) {
  const { palette } = useTheme();
  const [text, setText] = useState('');
  const [lastId, setLastId] = useState<string | null>(null);
  if (sitting && sitting.id !== lastId) {
    setLastId(sitting.id);
    setText(String(sitting.minutes));
  }
  if (!sitting && lastId !== null) setLastId(null);
  const typed = /^\d{1,4}$/.test(text.trim()) ? Number(text.trim()) : null;
  const ok = typed != null && typed >= 1 && typed <= MAX_MINUTES;
  const save = () => {
    if (!sitting || !ok) return;
    if (typed !== sitting.minutes) onSave(sitting, typed!);
    else onClose();
  };
  return (
    <Sheet
      visible={!!sitting}
      onClose={onClose}
      title={t('activity.timedSitting.title')}
      left={{ label: t('common.cancel'), onPress: onClose }}
      right={{ label: t('common.done'), onPress: save, strong: true, disabled: !ok }}
      keyboard
      // On an SE at the largest text it is taller than the room above the keys: it scrolls, so Delete is never under them (SHEET-3).
      scroll
      testID="timed-sitting-sheet"
    >
      {sitting ? (
        <View style={styles.body}>
          <Text style={[typeV2.meta, styles.when, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME}>
            {`${formatTime(new Date(sitting.from))} – ${formatTime(new Date(sitting.to))}${between()}${t('activity.timedSitting.inRevision')}`}
          </Text>
          <View style={[styles.row, { borderColor: palette.separator }]}>
            <Text style={[typeV2.body, { color: palette.text }]} maxFontSizeMultiplier={CHROME}>
              {t('activity.readingPages.minutes')}
            </Text>
            <TextInput
              value={text}
              onChangeText={setText}
              // No return key: on a number pad React Native then adds a bar of its own with a Done, which iOS 26 draws see-through,
              // over the page (SHEET-3). The sheet's own Done saves.
              keyboardType="number-pad"
              maxLength={4}
              autoFocus
              style={[typeV2.body, styles.input, { color: ok ? palette.text : palette.red }]}
              maxFontSizeMultiplier={CHROME}
              accessibilityLabel={t('activity.readingPages.minutes')}
              testID="timed-sitting-minutes"
            />
          </View>
          <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={CHROME}>
            {t('activity.timedSitting.hint')}
          </Text>
          <Tap onPress={() => onDelete(sitting)} accessibilityRole="button" style={styles.delete} testID="timed-sitting-delete">
            <Text style={[typeV2.body, { color: palette.red }]} maxFontSizeMultiplier={CHROME}>
              {t('activity.timedSitting.delete')}
            </Text>
          </Tap>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 12 },
  when: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10 },
  input: { minWidth: 64, textAlign: 'right' },
  delete: { alignSelf: 'center', paddingVertical: 10 },
});
