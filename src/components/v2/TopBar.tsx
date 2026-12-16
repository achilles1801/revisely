import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, typeV2 } from '../../theme/v2';
import { Tap } from './Tap';
import { t } from '../../i18n';
import { backIcon } from '../../i18n/direction';
import { shrinkToFit } from './shrinkToFit';

type IconName = keyof typeof Ionicons.glyphMap;

/** A bare icon you can tap: 24pt, ink, no circle behind it. */
export function IconButton({
  icon,
  onPress,
  label,
  color,
  size = 24,
  testID,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  size?: number;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.iconButton}
      testID={testID}
    >
      <Ionicons name={icon} size={size} color={color ?? palette.text} />
    </Tap>
  );
}

/** A bar's sides with the back arrow alone: its 28 points and 8 more before the title. */
export const BACK_ONLY_SIDE = 36;

/**
 * A screen's top bar: back on the left, the title (or something else) in the
 * middle, actions on the right. The sides are the same width, so the middle is
 * centred.
 */
export function TopBar({
  title,
  center,
  onBack,
  left,
  right,
  separator,
  sideWidth,
}: {
  title?: string;
  center?: React.ReactNode;
  onBack?: () => void;
  left?: React.ReactNode;
  right?: React.ReactNode;
  separator?: boolean;
  /**
   * Each side's width (equal, so the middle stays centred): 84 fits two icons, 120 three. Left out, it is 84, or just
   * the back arrow's with nothing on the right: a title isn't cut beside an empty side (SET-7).
   */
  sideWidth?: number;
}) {
  const { palette } = useTheme();
  const width = sideWidth ?? (!right && (onBack || !left) ? BACK_ONLY_SIDE : 84);
  return (
    <View
      style={[
        styles.bar,
        separator && { borderBottomWidth: layoutV2.hairline, borderBottomColor: palette.separator },
      ]}
    >
      <View style={[styles.side, styles.left, { width }]}>
        {onBack ? <IconButton icon={backIcon()} onPress={onBack} label={t('common.back')} size={26} testID="back" /> : left}
      </View>
      <View style={styles.center}>
        {center ?? (title ? <BarTitle title={title} /> : null)}
      </View>
      <View style={[styles.side, styles.right, { width }]}>{right}</View>
    </View>
  );
}

/**
 * The top bar's title, for a `center` that adds to it (Settings' crescent in Ramadan, THEME-3). With `fit`, a name a little
 * too long for the middle shrinks (to 80%) before it is cut (an Insights page's, beside its range chip).
 */
export function BarTitle({ title, fit }: { title: string; fit?: boolean }) {
  const { palette } = useTheme();
  return (
    <Text
      {...(fit ? shrinkToFit([typeV2.barTitle, { color: palette.text }]) : { style: [typeV2.barTitle, { color: palette.text }] })}
      numberOfLines={1}
      accessibilityRole="header"
      maxFontSizeMultiplier={1.4}
      minimumFontScale={fit ? 0.8 : undefined}
    >
      {title}
    </Text>
  );
}

/**
 * A switch in the new design's colours: ink when on. In the middle of its row (SET-6): React Native's iPhone switch
 * otherwise puts itself at the row's top (`alignSelf: 'flex-start'`), above an icon centred beside two or three lines.
 */
export function Toggle({
  value,
  onValueChange,
  accessibilityLabel,
  disabled,
  testID,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ false: palette.switchOff, true: palette.primary }}
      thumbColor={value ? palette.onPrimary : palette.switchThumb}
      ios_backgroundColor={palette.switchOff}
      accessibilityLabel={accessibilityLabel}
      style={styles.toggle}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: layoutV2.gutter,
  },
  side: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  left: { justifyContent: 'flex-start' },
  right: { justifyContent: 'flex-end' },
  center: { flex: 1, alignItems: 'center' },
  toggle: { alignSelf: 'center' },
  iconButton: { alignItems: 'center', justifyContent: 'center', minWidth: 28, minHeight: 28 },
});
