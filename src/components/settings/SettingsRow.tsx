import React from 'react';
import { AccessibilityState, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, typeV2 } from '../../theme/v2';
import { forwardIcon, START_TEXT } from '../../i18n/direction';
import { Tap } from '../v2/Tap';

type IconName = keyof typeof Ionicons.glyphMap;

/** A row's name stops growing at 1.6 times, what's beside or under it at 1.4 (SET-6). */
export const SETTINGS_NAME_SCALE = 1.6;
export const SETTINGS_TEXT_SCALE = 1.4;
/** Above this text size a row's value, or a wide control, goes under its name (SET-6). */
export const SETTINGS_STACK_FROM = 1.35;

/** Whether Settings' rows put their value under the name at this text size (SET-6). */
export function useSettingsStacked(): boolean {
  return useWindowDimensions().fontScale > SETTINGS_STACK_FROM;
}

export interface SettingsRowProps {
  icon?: IconName;
  /** In the icon's place: a drawn mark (Google's "G"), 24pt wide. */
  iconNode?: React.ReactNode;
  label: string;
  /** Lines the name may take (an email: one, two under large text). None: as many as it needs. */
  labelLines?: number;
  /** What it does, under the label. */
  subtitle?: string;
  subtitleTestID?: string;
  value?: string;
  valueTestID?: string;
  /** A control: a switch beside the name, or, with `wide`, pills that go under it at large text. */
  rightSlot?: React.ReactNode;
  wide?: boolean;
  onPress?: () => void;
  /** Off for a row whose tap changes it in place. */
  chevron?: boolean;
  destructive?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  testID?: string;
}

/**
 * Settings' one row: a 24pt icon, the name with what it does under it, then its value and a chevron, or its control. A
 * switch is level with the icon. At large text (SET-6) the value goes under the name, and so do wide controls; a switch
 * stays beside the name, with the explanation under both; nothing is cut or broken inside a word.
 */
export function SettingsRow({
  icon,
  iconNode,
  label,
  labelLines,
  subtitle,
  subtitleTestID,
  value,
  valueTestID,
  rightSlot,
  wide,
  onPress,
  chevron: withChevron = true,
  destructive,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  testID,
}: SettingsRowProps) {
  const { palette } = useTheme();
  const stacked = useSettingsStacked();
  const glyph = iconNode ?? (icon ? <Ionicons name={icon} size={24} color={destructive ? palette.red : palette.text} /> : null);
  const name = (
    <Text
      style={[typeV2.body, START_TEXT, { color: destructive ? palette.red : palette.text }]}
      maxFontSizeMultiplier={SETTINGS_NAME_SCALE}
      numberOfLines={labelLines}
      ellipsizeMode={labelLines ? 'middle' : undefined}
    >
      {label}
    </Text>
  );
  const under = subtitle ? (
    <Text style={[typeV2.meta, START_TEXT, { color: palette.secondary }]} maxFontSizeMultiplier={SETTINGS_TEXT_SCALE} testID={subtitleTestID}>
      {subtitle}
    </Text>
  ) : null;
  const chevron = onPress && withChevron && !rightSlot ? <Ionicons name={forwardIcon()} size={16} color={palette.secondary} /> : null;

  let row: React.ReactElement;
  if (!stacked) {
    row = (
      <View style={styles.row}>
        {glyph}
        <View style={[styles.text, !glyph && styles.indent]}>
          {name}
          {under}
        </View>
        {value !== undefined ? (
          <Text
            style={[typeV2.body, styles.value, { color: palette.secondary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={SETTINGS_TEXT_SCALE}
            testID={valueTestID}
          >
            {value}
          </Text>
        ) : null}
        {rightSlot}
        {chevron}
      </View>
    );
  } else {
    const valueUnder =
      value !== undefined ? (
        <Text style={[typeV2.meta, START_TEXT, { color: palette.secondary }]} maxFontSizeMultiplier={SETTINGS_TEXT_SCALE} testID={valueTestID}>
          {value}
        </Text>
      ) : null;
    const beside = rightSlot && !wide;
    row = beside ? (
      <View style={[styles.row, styles.stacked]}>
        <View style={styles.line}>
          {glyph}
          <View style={[styles.text, !glyph && styles.indent]}>{name}</View>
          {rightSlot}
        </View>
        {valueUnder || under ? (
          <View style={[styles.indent, styles.underSwitch]}>
            {valueUnder}
            {under}
          </View>
        ) : null}
      </View>
    ) : (
      <View style={[styles.row, styles.stacked]}>
        <View style={styles.line}>
          {glyph}
          <View style={[styles.text, !glyph && styles.indent]}>
            {name}
            {valueUnder}
            {under}
          </View>
          {chevron}
        </View>
        {rightSlot ? <View style={[styles.indent, styles.control]}>{rightSlot}</View> : null}
      </View>
    );
  }
  // A row that can't be pressed but says why (a version still to come, MEM-20): one element to VoiceOver, with its state.
  if (!onPress && accessibilityState)
    return (
      <View testID={testID} accessible accessibilityLabel={accessibilityLabel ?? [label, value ?? subtitle].filter(Boolean).join(', ')} accessibilityState={accessibilityState}>
        {row}
      </View>
    );
  if (!onPress) return testID ? <View testID={testID}>{row}</View> : row;
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (value ? `${label}, ${value}` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
      testID={testID}
    >
      {row}
    </Tap>
  );
}

/** The icon's width and the gap after it: where every name starts. */
const ICON_ROOM = 40;
/** A switch's width and the gap before it (iPhone's is 63pt wide, Android's 46dp). */
const SWITCH_ROOM = 80;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: layoutV2.gutter,
    gap: 16,
  },
  text: { flex: 1, minWidth: 0 },
  // A row without an icon lines up with the names of those with one.
  indent: { marginStart: ICON_ROOM },
  // The value shrinks (with an ellipsis) before the name does, and never takes more than about half the row.
  value: { flexShrink: 1, maxWidth: '55%', textAlign: 'right' },
  // Large text (SET-6).
  stacked: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'center', paddingVertical: 8, gap: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  underSwitch: { marginEnd: SWITCH_ROOM },
  control: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 8 },
});
