// The pieces of Activity's add sheets (mocks d5–d8), as the mocks draw them: a section label, the
// segmented What, the minutes field, a suggestion from the day, a tag chip and the closing info
// line. Each sheet (Memorized, Note, Revised elsewhere) puts its own together; the Memorized
// sheet's From and To are RangeFields.

import React from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { Tap } from '../v2/Tap';
import { Text } from '../v2/Text';
import { typeV2 } from '../../theme/v2';
import { BLOCK_ICON, REVISED_ICON, type BlockKind } from './BlockMark';
import { formatNumber, i18n, t } from '../../i18n';
import { localDigits, westernDigits } from '../../i18n/digits';
import { startInput } from '../../i18n/direction';

const MAX_SCALE = 1.4;

/**
 * The number pad has no return key (and an accessory bar above it doesn't show inside a sheet's
 * modal): a tap on the sheet's empty space, a segment or a strength puts the keyboard away.
 */
/** The day an add sheet adds to ('today', 'yesterday' or the day's own name), in words for a sentence. */
export function dayWords(dayName: string): string {
  if (dayName === 'today') return t('activity.add.today');
  if (dayName === 'yesterday') return t('activity.add.yesterday');
  return dayName;
}

export function DismissArea({ children }: { children: React.ReactNode }) {
  return (
    <Pressable onPress={Keyboard.dismiss} accessible={false} testID="activity-sheet-body">
      {children}
    </Pressable>
  );
}

/** "WHAT", "MINUTES", "HOW DID IT GO?" with "Optional" on the right. */
export function FormLabel({ text, right }: { text: string; right?: string }) {
  const { palette } = useTheme();
  return (
    <View style={styles.label}>
      <Text style={[typeV2.meta, styles.labelText, { color: palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE}>
        {text}
      </Text>
      {right ? (
        <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE}>
          {right}
        </Text>
      ) : null}
    </View>
  );
}

/** A segmented control: the chosen segment raised on the `bubble` track. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  testID,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: palette.bubble }]} accessibilityRole="tablist" testID={testID}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Tap
            key={o.value}
            onPress={() => {
              Keyboard.dismiss();
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={[styles.segBtn, on && [styles.segOn, { backgroundColor: palette.raised, shadowColor: palette.shadow }]]}
            testID={testID ? `${testID}-${o.value}` : undefined}
          >
            <Text style={[styles.segText, { color: on ? palette.text : palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE}>
              {o.label}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** The minutes, with "min" at the end. Kept in Western digits, shown in the app's; typed in either. */
export function MinutesField({ value, onChange, testID }: { value: string; onChange: (v: string) => void; testID: string }) {
  const { palette, isDark } = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: palette.bubble }]}>
      <TextInput
        testID={testID}
        value={localDigits(value, i18n.language)}
        onChangeText={(v) => onChange(westernDigits(v).replace(/[^0-9]/g, ''))}
        placeholder={formatNumber(0)}
        placeholderTextColor={palette.secondary}
        keyboardType="number-pad"
        keyboardAppearance={isDark ? 'dark' : 'light'}
        accessibilityLabel={t('activity.add.minutes')}
        maxFontSizeMultiplier={MAX_SCALE}
        style={[styles.input, startInput(), { color: palette.text }]}
      />
      <Text style={[typeV2.meta, { color: palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE}>
        {t('activity.insights.min')}
      </Text>
    </View>
  );
}

/**
 * What the day suggests ("From your session", "From your reading"): its label, its words and one
 * action (Add, Use) in a solid pill, on the accent's subtle ground.
 */
export function Suggestion({
  label,
  text,
  action,
  onAction,
  disabled,
  accessibilityLabel,
  testID,
}: {
  label: string;
  text: string;
  action: string;
  onAction: () => void;
  disabled?: boolean;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <View style={[styles.suggestion, { backgroundColor: palette.accentSubtle }]} testID={testID}>
      <Ionicons name="sparkles" size={18} color={palette.subtleText} />
      <View style={styles.flex}>
        <Text style={[typeV2.meta, styles.strong, { color: palette.subtleText }]} maxFontSizeMultiplier={MAX_SCALE}>
          {label}
        </Text>
        <Text style={[typeV2.body, { color: palette.text }]} maxFontSizeMultiplier={MAX_SCALE}>
          {text}
        </Text>
      </View>
      <Tap
        onPress={onAction}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[styles.suggestionPill, { backgroundColor: palette.primary }]}
        testID={testID ? `${testID}-action` : undefined}
      >
        <Text style={[typeV2.name, { color: palette.onPrimary }]} maxFontSizeMultiplier={MAX_SCALE}>
          {action}
        </Text>
      </Tap>
    </View>
  );
}

/** A note's "Show under" choice: the block's icon and name, in ink when chosen. */
export function TagChip({
  kind,
  label,
  on,
  onPress,
  testID,
}: {
  kind: BlockKind;
  label: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const { palette } = useTheme();
  const icon = kind === 'revised' ? REVISED_ICON : BLOCK_ICON[kind];
  return (
    <Tap
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={[styles.tag, on ? { backgroundColor: palette.text } : { borderWidth: 1, borderColor: palette.outline }]}
      testID={testID}
    >
      <Ionicons name={icon} size={13} color={on ? palette.bg : palette.secondary} />
      <Text style={[typeV2.meta, styles.strong, { color: on ? palette.bg : palette.text }]} maxFontSizeMultiplier={MAX_SCALE}>
        {label}
      </Text>
    </Tap>
  );
}

/** The closing line: an ⓘ and what the add will do. */
export function InfoLine({ text, testID }: { text: string; testID?: string }) {
  const { palette } = useTheme();
  return (
    <View style={styles.info} testID={testID}>
      <Ionicons name="information-circle-outline" size={15} color={palette.secondary} style={styles.infoIcon} />
      <Text style={[typeV2.meta, styles.flex, { color: palette.secondary }]} maxFontSizeMultiplier={MAX_SCALE}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strong: { fontWeight: '600' },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 8, marginHorizontal: 2 },
  labelText: { fontWeight: '600' },
  segment: { flexDirection: 'row', padding: 2, borderRadius: 11 },
  segBtn: { flex: 1, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: -0.23 },
  field: { flexDirection: 'row', alignItems: 'center', height: 48, paddingHorizontal: 14, borderRadius: 14 },
  input: { flex: 1, padding: 0, fontSize: 16, fontVariant: ['tabular-nums'] },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 12, borderRadius: 16 },
  suggestionPill: { height: 32, paddingHorizontal: 14, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14 },
  info: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 18 },
  infoIcon: { marginTop: 1 },
});
