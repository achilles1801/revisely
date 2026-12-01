// Under the sun (ACT-54, ACT-55): Juz | Surah | Page in one capsule, and with "Step" ‹ and › at its ends. It belongs to the drawing,
// so it touches it. An arrow steps at once, on the touch; held, it runs.

import React, { useEffect, useRef } from 'react';
import { I18nManager, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useHaptics } from '../../design/haptics';
import { t } from '../../i18n';
import { backIcon, forwardIcon } from '../../i18n/direction';
import { SUN_CUTS, type SunCut } from '../../lib/sunCut';
import { holdDelay } from '../../lib/sunMove';
import { Tap } from '../v2/Tap';

export const ROW_HEIGHT = 44;
/** What the row is on this screen: the capsule, and the arrows' width and distance from it. */
export function rowSizes(width: number): { capsule: number; arrow: number; gap: number } {
  if (width >= 400) return { capsule: 236, arrow: 60, gap: 12 };
  return width >= 360 ? { capsule: 212, arrow: 57, gap: 8 } : { capsule: 204, arrow: 48, gap: 6 };
}

export function SunCutRow({
  cut,
  onCut,
  onStep,
  testID = 'sun-cut',
}: {
  cut: SunCut;
  onCut: (next: SunCut) => void;
  onStep?: (by: 1 | -1) => void;
  testID?: string;
}) {
  const { palette } = useTheme();
  const haptics = useHaptics();
  const { width } = useWindowDimensions();
  const size = rowSizes(width);
  const room = Math.max(0, (width - size.capsule) / 2 - size.gap - size.arrow);
  return (
    <View style={[styles.row, { gap: size.gap }]} testID={testID}>
      {onStep ? <Arrow by={-1} cut={cut} onStep={onStep} width={size.arrow} room={room} gap={size.gap} /> : null}
      <View style={[styles.capsule, { width: size.capsule, backgroundColor: palette.fill }]} accessibilityRole="tablist">
        {SUN_CUTS.map((each, i) => {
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
              accessibilityLabel={t('sun.cutLabel', { name: t(`sun.${each}`), n: i + 1, of: SUN_CUTS.length })}
              accessibilityState={{ selected }}
              style={[styles.pill, selected ? { backgroundColor: palette.text } : null]}
              testID={`${testID}-${each}`}
            >
              <Text style={[styles.label, { color: selected ? palette.bg : palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {t(`sun.${each}`)}
              </Text>
            </Tap>
          );
        })}
      </View>
      {onStep ? <Arrow by={1} cut={cut} onStep={onStep} width={size.arrow} room={room} gap={size.gap} /> : null}
    </View>
  );
}

const PREVIOUS = { juz: 'sun.previousJuz', surah: 'sun.previousSurah', page: 'sun.previousPage' } as const;
const NEXT = { juz: 'sun.nextJuz', surah: 'sun.nextSurah', page: 'sun.nextPage' } as const;

function Arrow({
  by,
  cut,
  onStep,
  width,
  room,
  gap,
}: {
  by: 1 | -1;
  cut: SunCut;
  onStep: (by: 1 | -1) => void;
  width: number;
  room: number;
  gap: number;
}) {
  const { palette } = useTheme();
  const step = useRef(onStep);
  step.current = onStep;
  const hold = useRef<{ from: number; timer?: ReturnType<typeof setTimeout>; touched: boolean }>({
    from: 0,
    touched: false,
  });
  const stop = () => clearTimeout(hold.current.timer);
  useEffect(() => stop, []);
  const again = () => {
    const next = () => {
      step.current(by);
      again();
    };
    hold.current.timer = setTimeout(next, holdDelay(Date.now() - hold.current.from));
  };
  // What it takes of a touch: to the screen's edge, half way to the capsule, and a little over and under.
  const outer = by < 0 !== I18nManager.isRTL ? 'left' : 'right';
  const slop = { top: 8, bottom: 8, left: gap / 2, right: gap / 2, [outer]: room };
  return (
    <Tap
      onPressIn={() => {
        hold.current = { from: Date.now(), touched: true };
        step.current(by);
        again();
      }}
      onPressOut={stop}
      // VoiceOver presses without a touch.
      onPress={() => {
        if (!hold.current.touched) step.current(by);
        hold.current.touched = false;
      }}
      hitSlop={slop}
      accessibilityRole="button"
      accessibilityLabel={t(by < 0 ? PREVIOUS[cut] : NEXT[cut])}
      style={[styles.arrow, { width, backgroundColor: palette.fill }]}
      testID={by < 0 ? 'sun-previous' : 'sun-next'}
    >
      <Ionicons name={by < 0 ? backIcon() : forwardIcon()} size={24} color={palette.text} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', height: ROW_HEIGHT },
  capsule: { height: ROW_HEIGHT, borderRadius: ROW_HEIGHT / 2, padding: 2, flexDirection: 'row' },
  pill: { flex: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '600' },
  arrow: { height: ROW_HEIGHT, borderRadius: ROW_HEIGHT / 2, alignItems: 'center', justifyContent: 'center' },
});
