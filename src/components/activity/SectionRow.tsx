// A section of one Activity tab as a quiet row (ACT-35, version A): its name, one grey line, its figure at the end and ›.
// The whole row is one button that opens the section on a page of its own. The figure and its words never wrap and never
// push the name aside (ACT-37): each is one line, side by side, or the words under the figure above the usual text size
// (ROW_STACK_AT); their values come from lib/activityRowValues, short enough for an SE-wide screen at the largest text. The
// grey line is one line, always: the longest of its phrases that fits (FittingLine). The name is never cut: it wraps.

import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, typeV2 } from '../../theme/v2';
import { forwardIcon } from '../../i18n/direction';
import { spokenText } from '../../lib/passages';
import { Tap } from '../v2/Tap';
import { ChromeText } from './ChromeText';
import { FittingLine } from './FittingLine';
import { FIGURE_GAP, FIGURE_MOST, ROW_GAP, ROW_STACK_AT, type Ladder } from '../../lib/activityRowValues';
import { formatNumeral, t } from '../../i18n';

export function SectionRow({
  title,
  lines,
  figure,
  unit,
  red,
  onPress,
  separator = true,
  testID,
}: {
  title: string;
  /** The one grey line under the name, as whole phrases, the longest first (ACT-37); none leaves the name alone. */
  lines?: Ladder | null;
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
  const stacked = useWindowDimensions().fontScale >= ROW_STACK_AT;
  const spoken = [title, figure ? [figure, unit].filter(Boolean).join(' ') : null, lines?.[0]].filter(Boolean).map((s) => spokenText(s as string)).join(', ');
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={t('activity.oneTab.opensSection', { section: title })}
      style={[styles.row, separator && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.separator }]}
      testID={testID}
    >
      <View style={styles.words}>
        <ChromeText style={[styles.title, { color: palette.text }]} testID={testID ? `${testID}-name` : undefined}>
          {title}
        </ChromeText>
        {lines && lines.length > 0 ? <FittingLine lines={lines} color={palette.secondary} testID={testID ? `${testID}-line` : undefined} /> : null}
      </View>
      {figure ? (
        <View style={[styles.figure, stacked && styles.figureStacked]} testID={testID ? `${testID}-figure` : undefined}>
          <ChromeText style={[styles.number, { color: red ? palette.red : palette.text }]} numberOfLines={1} testID={testID ? `${testID}-number` : undefined}>
            {formatNumeral(figure)}
          </ChromeText>
          {unit ? (
            <ChromeText style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={1} testID={testID ? `${testID}-unit` : undefined}>
              {unit}
            </ChromeText>
          ) : null}
        </View>
      ) : null}
      <Ionicons name={forwardIcon()} size={16} color={palette.secondary} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: ROW_GAP, minHeight: 64, paddingVertical: 12, marginStart: layoutV2.gutter, paddingEnd: layoutV2.gutter },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  figure: { flexDirection: 'row', alignItems: 'baseline', gap: FIGURE_GAP, maxWidth: `${FIGURE_MOST * 100}%`, justifyContent: 'flex-end' },
  figureStacked: { flexDirection: 'column', alignItems: 'flex-end', gap: 0 },
  number: { fontSize: 20, lineHeight: 24, fontWeight: '700' },
});
