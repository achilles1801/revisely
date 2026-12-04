// The day view's figures as they look (mock d1): the Revised mark's progress ring,
// the page strip under it, the strength counts, and the window footer. Colours come
// from the palette only.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { typeV2 } from '../../theme/v2';
import { useLargeText } from '../v2/NameValue';
import { Tap } from '../v2/Tap';
import { describePassage, pageRunEnds, spokenText } from '../../lib/passages';
import type { StripCell, Strength } from '../../lib/activityDayParts';
import { formatNumber, t } from '../../i18n';

/**
 * The Revised mark: a ring filled to the share revised; a check in its centre when done (about half the ring,
 * inside the stroke at every size).
 *
 * The ring is drawn behind (absolute) and the check is the box's one child, centred by it. An icon is text: given
 * `absoluteFill` it fills the ring's box and its glyph sits at the box's top start, cut by the ring (Majd's Calendar
 * day card, Nov 26 2026). `ringChildrenCentred` (jest/rings.ts) checks every ring and disc for it.
 */
export function ProgressRing({
  fraction,
  done,
  size = 40,
  stroke = 3,
  color,
  bareAtZero = false,
  dashedAtZero = false,
  children,
}: {
  fraction: number;
  done: boolean;
  size?: number;
  stroke?: number;
  color?: string;
  /** Nothing over the track at 0: an arc of no length still draws its round ends, a dot at the top (seen on Android). */
  bareAtZero?: boolean;
  /** At 0, its track dashed: nothing done yet, never an empty circle (Majd, Dec 4 2026: "the empty circle is bad ui tbh if i haven't
   *  started yet"). */
  dashedAtZero?: boolean;
  /** Drawn inside it, in its frame (the day card's memorizing ring, HOME-11). */
  children?: React.ReactNode;
}) {
  const { palette } = useTheme();
  const ink = color ?? palette.primary;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityLabel={done ? t('activity.marks.revisedDone') : t('activity.marks.percentRevised', { n: Math.round(f * 100) })}
      testID="progress-ring"
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={dashedAtZero && f === 0 ? palette.secondary : palette.track}
          strokeWidth={dashedAtZero && f === 0 ? Math.max(1.5, stroke / 3) : stroke}
          strokeDasharray={dashedAtZero && f === 0 ? '3 5' : undefined}
          fill="none"
          testID={dashedAtZero && f === 0 ? 'progress-ring-dashed' : undefined}
        />
        {children}
        {(bareAtZero || dashedAtZero) && f === 0 ? null : (
          <Circle
            testID="progress-ring-arc"
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={ink}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${c * f} ${c}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {done ? <Ionicons name="checkmark" size={Math.round(size * 0.45)} color={ink} testID="progress-ring-check" /> : null}
    </View>
  );
}

const cellState = (state: StripCell['state']): string =>
  state === 'revised' ? t('activity.marks.revised') : state === 'skipped' ? t('activity.marks.skipped') : t('activity.marks.notReached');

/**
 * One cell per assigned page (gap audit §4): revised primary, skipped hollow, not reached dimmed, a red
 * dot under a weak page (only with Smart Tracking: ACT-19); the surahs it starts and ends in under it
 * (NAME-1). Over 30 pages, two rows. A tap on a page opens it in the reader (ACT-20; Majd, Nov 8 2026).
 */
export function PageStrip({ cells, onOpenPage }: { cells: StripCell[]; onOpenPage?: (page: number) => void }) {
  const { palette, isDark } = useTheme();
  if (cells.length === 0) return null;
  const rows = cells.length > 30 ? [cells.slice(0, Math.ceil(cells.length / 2)), cells.slice(Math.ceil(cells.length / 2))] : [cells];
  const anyWeak = cells.some((c) => c.weak);
  const [start, end] = pageRunEnds(cells[0].page, cells[cells.length - 1].page);
  return (
    <View testID="activity-page-strip">
      {rows.map((row, r) => (
        <View key={r} style={[styles.strip, r > 0 && styles.stripNext]}>
          {row.map((c) => (
            <Tap
              key={c.page}
              onPress={onOpenPage ? () => onOpenPage(c.page) : undefined}
              disabled={!onOpenPage}
              accessibilityRole="button"
              accessibilityLabel={t(c.weak ? 'activity.marks.stripCellWeak' : 'activity.marks.stripCell', { passage: spokenText(describePassage([c.page])), state: cellState(c.state) })}
              accessibilityHint={onOpenPage ? t('activity.juz.opensInReader') : undefined}
              hitSlop={{ top: 8, bottom: 8 }}
              style={styles.stripCol}
              testID={`strip-page-${c.page}`}
            >
              <View
                style={[
                  styles.cell,
                  c.state === 'revised' && { backgroundColor: palette.primary },
                  c.state === 'skipped' && { borderWidth: 1.5, borderColor: isDark ? palette.secondary : palette.outline },
                  c.state === 'not-reached' && { backgroundColor: palette.track, opacity: isDark ? 0.8 : 0.55 },
                ]}
              />
              {anyWeak ? (
                <View style={[styles.weakDot, { backgroundColor: c.weak ? palette.red : 'transparent' }]} testID={c.weak ? `strip-weak-${c.page}` : undefined} />
              ) : null}
            </Tap>
          ))}
        </View>
      ))}
      <View style={[styles.ends, { marginTop: anyWeak ? 2 : 5 }]}>
        <Text style={[typeV2.meta, styles.end, { color: palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={1.4} testID="strip-start">
          {start}
        </Text>
        <Text style={[typeV2.meta, styles.end, styles.endRight, { color: palette.secondary }]} numberOfLines={1} maxFontSizeMultiplier={1.4} testID="strip-end">
          {end}
        </Text>
      </View>
    </View>
  );
}

/** Without Smart Tracking, in strength's place: what the strip shows, in words ("18 revised · 2 skipped"). */
export function StripSummary({ text }: { text: string }) {
  const { palette } = useTheme();
  if (!text) return null;
  return (
    <Text style={[typeV2.meta, styles.summary, { color: palette.secondary }]} maxFontSizeMultiplier={1.4} testID="activity-strip-summary">
      {text}
    </Text>
  );
}

/** "● 2 weak  ● 4 moderate  ● 12 strong" in the status colours; a count of 0 is not shown. */
export function StrengthCounts({ counts }: { counts: Record<Strength, number> }) {
  const { palette } = useTheme();
  const large = useLargeText();
  const items: { key: Strength; color: string; label: string }[] = [
    { key: 'weak', color: palette.red, label: t('activity.juz.count.weak') },
    { key: 'moderate', color: palette.secondary, label: t('activity.juz.count.moderate') },
    { key: 'strong', color: palette.good, label: t('activity.juz.count.strong') },
  ];
  const shown = items.filter((i) => counts[i.key] > 0);
  if (shown.length === 0) return null;
  return (
    <View style={[styles.counts, large && styles.countsLarge]} testID="activity-strength">
      {shown.map((i) => (
        <View key={i.key} style={styles.count}>
          <View style={[styles.countDot, { backgroundColor: i.color }]} />
          <Text style={[typeV2.meta, styles.tabular, { color: palette.text, fontWeight: '600' }]} maxFontSizeMultiplier={1.4}>
            {formatNumber(counts[i.key])}
          </Text>
          <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={1.4}>
            {i.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The window the day covers, last on the day (after the last block's hairline). */
export function WindowFooter({ text }: { text: string }) {
  const { palette } = useTheme();
  return (
    <View style={styles.footer} testID="activity-day-footer">
      <Ionicons name="moon-outline" size={13} color={palette.secondary} />
      {/* Chrome: it stops growing at 1.4× (it ran to four lines at the largest text). */}
      <Text style={[typeV2.meta, { color: palette.secondary, flex: 1 }]} maxFontSizeMultiplier={1.4}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: 3 },
  stripNext: { marginTop: 6 },
  stripCol: { flex: 1, alignItems: 'center' },
  cell: { alignSelf: 'stretch', height: 20, borderRadius: 4 },
  weakDot: { width: 5, height: 5, borderRadius: 2.5, marginTop: 4 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  end: { flexShrink: 1 },
  endRight: { textAlign: 'right' },
  summary: { marginTop: 10 },
  tabular: { fontVariant: ['tabular-nums'] },
  counts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6, marginTop: 10 },
  // Large text (TEXT-1): closer, so the three stay on one line on an SE.
  countsLarge: { columnGap: 8 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  countDot: { width: 7, height: 7, borderRadius: 3.5, marginRight: 2 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
});
