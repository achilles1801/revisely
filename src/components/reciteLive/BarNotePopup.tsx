import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../v2/Text';
import Reanimated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { radiusV2, typeV2 } from '../../theme/v2';
import { spacing } from '../../theme/spacing';
import { t } from '../../i18n';

/** How long it takes to fade away. */
export const NOTE_FADE_MS = 220;
/** As far as the sentence grows with the text size: at the largest text it is 30 pt, and whole on an SE. */
export const NOTE_MAX_SCALE = 2;

/**
 * The whole of the line the take's bar has room for the start of (RECITE-31; Majd, Nov 29 2026: "if u click on it then a
 * small pop up with the full text comes up that auto fades after 5 seconds or click again to close"). A card just above
 * the bar, as the mic's menu is, so it's never under the finger that opened it nor over the bar's buttons. A view in the
 * screen that takes no touch but its own: the page, Pause and Stop work while it shows. The layer keeps its time.
 *
 * Opaque from its first frame (a fade in that Android loses would leave it unseen, as UndoToast's was); only its going
 * fades, and it is taken away by a timer, whatever becomes of the animation.
 */
export function BarNotePopup({
  note,
  open,
  bottom,
  onClose,
}: {
  note: { text: string; colour: string } | null;
  open: boolean;
  /** From the screen's bottom edge: just over the bar. */
  bottom: number;
  onClose: () => void;
}) {
  const { palette, isDark } = useTheme();
  const showing = open && note != null;
  // What it said stays while it fades.
  const last = useRef(note);
  if (showing) last.current = note;
  const [mounted, setMounted] = useState(showing);
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (showing) {
      opacity.value = 1;
      setMounted(true);
      return undefined;
    }
    opacity.value = withTiming(0, { duration: NOTE_FADE_MS, reduceMotion: ReduceMotion.Never });
    const gone = setTimeout(() => setMounted(false), NOTE_FADE_MS);
    return () => clearTimeout(gone);
  }, [showing, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const said = last.current;
  if (!(showing || mounted) || !said) return null;
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <Reanimated.View
        pointerEvents={showing ? 'auto' : 'none'}
        style={[
          styles.card,
          { backgroundColor: palette.sheet, borderColor: palette.outline, shadowColor: palette.shadow, shadowOpacity: isDark ? 0 : 0.14 },
          fade,
        ]}
      >
        <Pressable
          onPress={onClose}
          onAccessibilityEscape={onClose}
          style={styles.body}
          accessibilityRole="button"
          accessibilityLabel={said.text}
          accessibilityHint={t('common.close')}
          testID="recite-note-popup"
        >
          <View style={[styles.dot, { backgroundColor: said.colour }]} />
          <Text style={[typeV2.body, styles.text, { color: palette.text }]} maxFontSizeMultiplier={NOTE_MAX_SCALE}>
            {said.text}
          </Text>
        </Pressable>
      </Reanimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.sm + 2, right: spacing.sm + 2, alignItems: 'center' },
  card: {
    maxWidth: 400,
    borderRadius: radiusV2.cancel,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 18,
    elevation: 8,
  },
  body: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  dot: { width: 9, height: 9, borderRadius: 4.5, flexShrink: 0 },
  text: { flexShrink: 1 },
});
