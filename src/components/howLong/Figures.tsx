// How long things take, first and large (ACT-49; Majd, Nov 30 2026: "it should be easy to open the page and figure out how long
// they typically spend on x"): a figure for each thing there is enough of, side by side, and a tap shows that one's drawing under
// them. One alone is drawn alone, with nothing to tap. The numbers shrink before they would be cut; what they are of wraps.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { t } from '../../i18n';
import type { Figure } from '../../lib/howLong/words';
import type { TimeKind } from '../../lib/howLong/times';
import { layoutV2, typeV2 } from '../../theme/v2';
import { ChromeText } from '../activity/ChromeText';
import { shrinkToFit } from '../v2/shrinkToFit';
import { Tap } from '../v2/Tap';

export function Figures({ figures, kind, onPick }: { figures: readonly Figure[]; kind: TimeKind; onPick: (kind: TimeKind) => void }) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const alone = figures.length === 1;
  return (
    <View style={styles.row} accessibilityRole={alone ? undefined : 'tablist'} accessibilityLabel={alone ? undefined : t('howLong.figuresLabel')} testID="how-long-figures">
      {figures.map((f) => {
        const on = f.kind === kind;
        const words = (
          <>
            {/* One line, the unit in it, so they are on one baseline at any size and shrink together. */}
            <ChromeText
              {...shrinkToFit([styles.value, typeV2.numeral, { color: on ? palette.text : palette.secondary }])}
              numberOfLines={1}
              minimumFontScale={0.5}
              testID={`how-long-${f.kind}-value`}
            >
              {f.value}
              {f.unit ? <ChromeText style={[typeV2.body, styles.unit, { color: palette.secondary }]}>{` ${f.unit}`}</ChromeText> : null}
            </ChromeText>
            <ChromeText style={[typeV2.meta, styles.of, { color: on ? palette.text : palette.secondary }]} testID={`how-long-${f.kind}-of`}>
              {f.of}
            </ChromeText>
          </>
        );
        return alone ? (
          <View key={f.kind} style={styles.cell} accessible accessibilityLabel={f.spoken} testID={`how-long-${f.kind}`}>
            {words}
          </View>
        ) : (
          <Tap
            key={f.kind}
            onPress={() => {
              if (on) return;
              haptics.selection();
              onPick(f.kind);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={f.spoken}
            style={[styles.cell, styles.tab, on && { backgroundColor: palette.bubble }]}
            testID={`how-long-${f.kind}`}
          >
            {words}
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, paddingHorizontal: layoutV2.gutter - 4, paddingTop: 14 },
  cell: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 6 },
  tab: { borderRadius: 16, minHeight: 84 },
  value: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8, textAlign: 'center', alignSelf: 'stretch' },
  unit: { fontWeight: '400', letterSpacing: 0 },
  of: { marginTop: 2, textAlign: 'center' },
});
