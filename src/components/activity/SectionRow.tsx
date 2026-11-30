// A section of one Activity tab as a quiet row (ACT-35, ACT-45): its name, its figure at the end and ›, on one line. The whole
// row is one button that opens the section on a page of its own. Nothing on it wraps or is cut (ACT-37): the figure and its words
// are side by side, or the words under the figure where the screen is narrow for its text size (rowStacks, every row at once);
// their values come from lib/activityRowValues, short enough for a zoomed SE at the largest text.

import React from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, typeV2 } from '../../theme/v2';
import { forwardIcon } from '../../i18n/direction';
import { spokenText } from '../../lib/passages';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { FIGURE_GAP, NAME_MIN_SCALE, ROW_CHEVRON, ROW_CHEVRON_GAP, ROW_GAP, rowStacks } from '../../lib/activityRowValues';
import { formatNumeral, t } from '../../i18n';
import { shrinkToFit } from '../v2/shrinkToFit';

/** The row's least height: the mock's 37 pt is too little to tap among six others, and Revo's button still covers none of them. */
export const ROW_MIN_HEIGHT = 40;

/** A row's figure and its words, side by side or one over the other. */
export function RowFigure({ figure, unit, red, size = 16, testID }: { figure?: string | null; unit?: string | null; red?: boolean; size?: number; testID?: string }) {
  const { palette } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  if (!figure && !unit) return null;
  return (
    <View style={[styles.figure, rowStacks(width, fontScale) && styles.figureStacked]} testID={testID ? `${testID}-figure` : undefined}>
      {figure ? (
        <ChromeText
          style={[styles.number, { fontSize: size, lineHeight: size + 6, color: red ? palette.red : palette.text }]}
          numberOfLines={1}
          testID={testID ? `${testID}-number` : undefined}
        >
          {formatNumeral(figure)}
        </ChromeText>
      ) : null}
      {unit ? (
        <ChromeText style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={1} testID={testID ? `${testID}-unit` : undefined}>
          {unit}
        </ChromeText>
      ) : null}
    </View>
  );
}

export function SectionRow({
  title,
  figure,
  unit,
  red,
  onPress,
  separator = true,
  testID,
}: {
  title: string;
  /** The figure at the end ("87%", "27"), and its words after it ("of the last 30 days"). */
  figure?: string | null;
  unit?: string | null;
  /** The figure in red (Gaps: pages late). */
  red?: boolean;
  onPress: () => void;
  /** A hairline under the row (the list's last row has none). */
  separator?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  const spoken = [title, [figure, unit].filter(Boolean).join(' ')].filter(Boolean).map((s) => spokenText(s as string)).join(', ');
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={t('activity.oneTab.opensSection', { section: title })}
      style={[styles.row, separator && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.separator }]}
      testID={testID}
    >
      <ChromeText {...shrinkToFit([styles.title, { color: palette.text }])} numberOfLines={1} minimumFontScale={NAME_MIN_SCALE} testID={testID ? `${testID}-name` : undefined}>
        {title}
      </ChromeText>
      <View style={styles.end}>
        <RowFigure figure={figure} unit={unit} red={red} testID={testID} />
        <Ionicons name={forwardIcon()} size={ROW_CHEVRON} color={palette.secondary} />
      </View>
    </Tap>
  );
}

/** A row's two ends: the name takes what the figure leaves. */
const line: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP };
const styles = StyleSheet.create({
  row: { ...line, minHeight: ROW_MIN_HEIGHT, paddingVertical: 6, marginStart: layoutV2.gutter, paddingEnd: layoutV2.gutter },
  title: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, fontWeight: '500' },
  end: { flexDirection: 'row', alignItems: 'center', gap: ROW_CHEVRON_GAP },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: FIGURE_GAP, justifyContent: 'flex-end' },
  figureStacked: { flexDirection: 'column', alignItems: 'flex-end', gap: 0 },
  number: { fontWeight: '700', letterSpacing: -0.2 },
});
