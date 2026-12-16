// What a list under a search box is tapped with (SHEET-4): it takes the first tap with the keyboard up.
//
// A v2/Tap there (React Native's Pressable) got the touch and never pressed: touch start and end on the row, no press-in, and the
// keyboard went away; only a second tap picked it. The iOS E2E app log showed it in Answer first's sheet and the find sheet, whose
// lists shrink as you type (runs 47729379814 and 47762529281, Dec 7 2026); Revised elsewhere's list took the first tap (47758260959).
// Gesture Handler's press takes the first tap in both (47737791990). It looks like a Tap: it dims while held, and E2E builds trace
// each press (lib/e2e/taps).
import React from 'react';
import { StyleSheet, type AccessibilityRole, type AccessibilityState, type Insets, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';

export interface PickTapProps {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  testID?: string;
  disabled?: boolean;
  hitSlop?: number | Insets;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
}

export function PickTap({ onPress, style, children, testID, disabled, hitSlop, accessibilityRole = 'button', accessibilityLabel, accessibilityState }: PickTapProps) {
  const press = onPress ? () => onPress() : undefined;
  // E2E builds trace each press's stages (lib/e2e/taps); every other build drops this line (the variable is inlined).
  const traced =
    process.env.EXPO_PUBLIC_E2E === '1'
      ? // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('../../lib/e2e/taps') as typeof import('../../lib/e2e/taps')).traceTap({ testID, onPress: press })
      : null;
  return (
    <Pressable
      onPress={(traced?.onPress ?? press) as ((e: unknown) => void) | undefined}
      onPressIn={traced?.onPressIn as ((e: unknown) => void) | undefined}
      onPressOut={traced?.onPressOut as ((e: unknown) => void) | undefined}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={({ pressed }) => [style, pressed && styles.held]}
      testID={testID}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  held: { opacity: 0.55 },
});
