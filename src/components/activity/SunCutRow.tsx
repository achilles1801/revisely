// Juz | Surah | Page, in one capsule under the sun (ACT-54): it belongs to the drawing, so it touches it.

import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { t } from '../../i18n';
import { SUN_CUTS, type SunCut } from '../../lib/sunCut';
import { Tap } from '../v2/Tap';

export const ROW_HEIGHT = 44;
/** The capsule's width on this screen: a third of the three's a pill. */
export const capsuleWidth = (width: number, pills: number): number =>
  Math.round(((width >= 400 ? 236 : width >= 360 ? 212 : 204) * pills) / SUN_CUTS.length);

export function SunCutRow({
  cut,
  cuts,
  onCut,
  testID = 'sun-cut',
}: {
  cut: SunCut;
  cuts: readonly SunCut[];
  onCut: (next: SunCut) => void;
  testID?: string;
}) {
  return <CutRow cut={cut} cuts={cuts} name={(each) => t(`sun.${each}`)} onCut={onCut} testID={testID} />;
}

/** The capsule itself, whatever is cut (the time tab has days too, ACT-59). */
export function CutRow<C extends string>({
  cut,
  cuts,
  name,
  onCut,
  testID,
}: {
  cut: C;
  cuts: readonly C[];
  name: (cut: C) => string;
  onCut: (next: C) => void;
  testID: string;
}) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const { width } = useWindowDimensions();
  return (
    <View style={styles.row} testID={testID}>
      <View style={[styles.capsule, { width: capsuleWidth(width, cuts.length), backgroundColor: palette.fill }]} accessibilityRole="tablist">
        {cuts.map((each, i) => {
          const selected = each === cut;
          return (
            <Tap
              key={each}
              onPress={() => {
                if (selected) return;
                haptics.selection();
                onCut(each);
              }}
              accessibilityRole="tab"
              accessibilityLabel={t('sun.cutLabel', { name: name(each), n: i + 1, of: cuts.length })}
              accessibilityState={{ selected }}
              style={[styles.pill, selected ? { backgroundColor: palette.text } : null]}
              testID={`${testID}-${each}`}
            >
              <Text style={[styles.label, { color: selected ? palette.bg : palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {name(each)}
              </Text>
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', height: ROW_HEIGHT },
  capsule: { height: ROW_HEIGHT, borderRadius: ROW_HEIGHT / 2, padding: 2, flexDirection: 'row' },
  pill: { flex: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '600' },
});
