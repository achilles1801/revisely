// The Activity block marks (gap audit §1 B, I): one map of icons, used by the day view and the calendar's
// picked-day preview. Revised is the progress ring (RevisedMark); the other blocks are a bubble circle.

import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { t } from '../../i18n';

export type BlockKind = 'revised' | 'memorized' | 'read' | 'notes' | 'recited';

/** The one icon per block. (`stopwatch-outline` is only a timed Read item's own icon.) */
export const BLOCK_ICON: Record<Exclude<BlockKind, 'revised'>, React.ComponentProps<typeof Ionicons>['name']> = {
  memorized: 'leaf-outline',
  read: 'book-outline',
  notes: 'document-text-outline',
  // Recite's takes, Recited and Spot test (RecitedMark draws the same icon).
  recited: 'mic-outline',
};

/** The Revised block's glyph, inside its ring. */
export const REVISED_ICON = 'repeat' as const;

/** A bubble circle with its block's icon (36 across, icon 18 in text; the icon is half the mark at any size). */
export function BlockMark({ kind, size = 36 }: { kind: Exclude<BlockKind, 'revised'>; size?: number }) {
  const { palette } = useTheme();
  return (
    <View style={[styles.bubble, { width: size, height: size, borderRadius: size / 2, backgroundColor: palette.bubble }]}>
      <Ionicons name={BLOCK_ICON[kind]} size={Math.round(size * 0.5)} color={palette.text} />
    </View>
  );
}

/** The timeline's day (MemorizationTimeline), and how far a calendar's number grows with the text. */
const OUTLINE = 26;
const OUTLINE_MAX_SCALE = 1.4;

/**
 * A day worked on with nothing marked, on its number in the calendar and the week: the timeline's own outline, at its size (MEM-14),
 * growing with the number to the disc's (it crossed a number at the largest text).
 */
export function WorkedOutline({ disc }: { disc: number }) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const size = Math.min(disc, OUTLINE * Math.max(1, Math.min(fontScale, OUTLINE_MAX_SCALE)));
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none" testID="calendar-worked">
      <View style={[styles.outline, { width: size, height: size, borderRadius: size / 2, borderColor: palette.done }]} testID="calendar-worked-ring" />
    </View>
  );
}

/** The Worked on block's (MEM-19): the Memorized leaf in a ring, not a filled bubble, as the day is outlined in the timeline. */
export function WorkedMark({ size = 36 }: { size?: number }) {
  const { palette } = useTheme();
  return (
    <View style={[styles.bubble, styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: palette.done }]}>
      <Ionicons name={BLOCK_ICON.memorized} size={Math.round(size * 0.5)} color={palette.text} />
    </View>
  );
}

/**
 * The Revised block's mark: the day's progress as a ring (3pt, primary on track, 36 across), with the
 * repeat glyph in its centre (17, text). Done: a solid done disc with a checkmark (19, onDone).
 */
export function RevisedMark({ fraction, done, size = 36 }: { fraction: number; done: boolean; size?: number }) {
  const { palette } = useTheme();
  if (done) {
    return (
      <View style={[styles.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: palette.done }]} accessibilityLabel={t('activity.marks.revisedDone')}>
        <Ionicons name="checkmark" size={Math.round(size * 0.52)} color={palette.onDone} />
      </View>
    );
  }
  // 3pt from 30 across (the block's 36), 2.5 on the small marks (a sheet's title, the preview).
  const stroke = size >= 30 ? 3 : 2.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <View style={[styles.center, { width: size, height: size }]} accessibilityLabel={t('activity.marks.percentRevised', { n: Math.round(f * 100) })}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={palette.track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={palette.primary}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c * f} ${c}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Ionicons name={REVISED_ICON} size={Math.round(size * 0.47)} color={palette.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 2 },
  outline: { borderWidth: 2 },
  center: { alignItems: 'center', justifyContent: 'center' },
});
