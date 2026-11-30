import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { I18nManager, Keyboard, type KeyboardEvent, Modal, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { useReduceMotion } from '../../design/motion';
import { layoutV2 } from '../../theme/v2';
import { Backdrop } from '../Backdrop';
import { DISMISS_FALLBACK_MS, shouldDismiss } from '../v2/Sheet';
import { ModalNest, useModalTurn } from '../v2/modalTurn';
import { REVO_KEYBOARD_PAD, REVO_TOP_GAP, keyboardCover, keyboardOverSheet, revoHeights, revoSheetFit } from '../../lib/revo/sheetFit';
import { t } from '../../i18n';

/** Revo opens at about half the screen; a conversation, or a drag up, takes it to full height. */
export const REVO_MEDIUM = 0.55;
export const REVO_RADIUS = 22;
const SPRING = { damping: 24, stiffness: 300, mass: 0.8 };

/** How much of the sheet's frame the keyboard covers (keyboardOverSheet, keyboardCover), live, with the keyboard's own duration. */
function useKeyboardCover(frameHeight: number, bottomInset: number): { cover: number; duration: number; rest: number } {
  const [keyboard, setKeyboard] = useState({ height: 0, duration: 0 });
  const base = useRef(frameHeight);
  if (keyboard.height === 0 && frameHeight > 0) base.current = frameHeight;
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = (e: KeyboardEvent) => setKeyboard({ height: e.endCoordinates?.height ?? 0, duration: e.duration ?? 0 });
    const hidden = (e: KeyboardEvent) => setKeyboard({ height: 0, duration: e?.duration ?? 0 });
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', shown),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', hidden),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  const height = keyboardOverSheet(keyboard.height, Platform.OS, bottomInset);
  return { cover: keyboardCover(height, base.current, frameHeight), duration: keyboard.duration, rest: base.current };
}

/**
 * Revo's sheet: the `sheet` ground, radius 22, a 40 × 4 handle, and one soft Indigo glow at
 * the top-left (top-right in Arabic). Two heights: medium (55%) and full. Dragging the handle up expands it; down
 * shrinks a full sheet, or closes a medium one (as every sheet closes: past the distance or a
 * fling). A tap on the backdrop closes it; VoiceOver's escape too. With the keyboard up it sits on
 * the keyboard and gets shorter (revoSheetFit): the header stays, the composer rides up.
 */
export function RevoSheetFrame({
  visible,
  onClose,
  full,
  onFullChange,
  children,
  testID = 'revo-sheet',
}: {
  visible: boolean;
  onClose: () => void;
  full: boolean;
  onFullChange: (full: boolean) => void;
  children: React.ReactNode;
  testID?: string;
}) {
  const { palette } = useTheme();
  const glow = palette.revo.sheetGlow;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  // The frame the sheet sits in (the modal's root), measured; the window's height until then.
  const [frameHeight, setFrameHeight] = useState(height);
  const { cover, duration, rest } = useKeyboardCover(frameHeight, insets.bottom);
  // From the frame (keyboard down), not the window: Android's window leaves the system bars out.
  const { full: fullHeight, medium: mediumHeight, span } = revoHeights({ window: height, frame: rest, top: insets.top, medium: REVO_MEDIUM });
  // One sheet at a time (v2/modalTurn): it shows once no other sheet is up or still going, and
  // holds its turn until it has gone, so a sheet opened from it (Open Jump to…) waits for it.
  const { turn, release } = useModalTurn(visible);
  const [shown, setShown] = useState(false);
  const hidden = useCallback(() => {
    setShown(false);
    if (Platform.OS !== 'ios') release();
  }, [release]);
  // iOS: the turn passes on once the modal has been dismissed (onDismiss), or after the fallback.
  useEffect(() => {
    if (shown || turn) return;
    if (Platform.OS !== 'ios') {
      release();
      return;
    }
    const timer = setTimeout(release, DISMISS_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [shown, turn, release]);

  // How far the sheet sits below its place: 0 shown, a sheet's height gone.
  const offset = useSharedValue(span);
  const sheetH = useSharedValue(full ? fullHeight : mediumHeight);
  const drag = useSharedValue(0);
  // The keyboard's cover and the room above it, for the sheet's style on the UI thread.
  const lift = useSharedValue(0);
  const room = useSharedValue(frameHeight - insets.top - REVO_TOP_GAP);
  useEffect(() => {
    const fit = revoSheetFit({ frameHeight, top: insets.top, keyboard: cover, target: fullHeight });
    const ms = Math.max(120, duration || 250);
    lift.value = withTiming(fit.lift, { duration: ms });
    room.value = withTiming(fit.height, { duration: ms });
  }, [cover, duration, frameHeight, fullHeight, insets.top, lift, room]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const fullRef = useRef(onFullChange);
  fullRef.current = onFullChange;

  useEffect(() => {
    sheetH.value = reduceMotion ? withTiming(full ? fullHeight : mediumHeight, { duration: 120 }) : withSpring(full ? fullHeight : mediumHeight, SPRING);
  }, [full, fullHeight, mediumHeight, reduceMotion, sheetH]);

  useEffect(() => {
    if (turn) {
      setShown(true);
      // It rises at the height it opens at (the opt-in and a conversation at full height), rather
      // than coming up at the medium height and growing.
      sheetH.value = full ? fullHeight : mediumHeight;
      drag.value = 0;
      offset.value = span;
      offset.value = withTiming(0, { duration: 260 });
    } else if (shown) {
      offset.value = withTiming(span, { duration: 200 }, (done) => {
        if (done) runOnJS(hidden)();
      });
    }
    // Only the turn drives it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-10, 10])
        .failOffsetX([-24, 24])
        .onUpdate((e) => {
          drag.value = e.translationY;
        })
        .onEnd((e) => {
          const up = e.translationY < -40 || e.velocityY < -800;
          if (up) {
            drag.value = withSpring(0, SPRING);
            runOnJS(fullRef.current)(true);
            return;
          }
          if (shouldDismiss(e.translationY, e.velocityY, sheetH.value)) {
            drag.value = withSpring(0, SPRING);
            if (sheetH.value > mediumHeight + 40) runOnJS(fullRef.current)(false);
            else runOnJS(closeRef.current)();
            return;
          }
          drag.value = withSpring(0, SPRING);
        })
        .withTestId(`${testID}-drag`),
    [drag, sheetH, mediumHeight, testID],
  );

  const sheetStyle = useAnimatedStyle(() => ({
    // With the keyboard up: no taller than the room above it, and lifted onto it.
    height: Math.min(sheetH.value, room.value),
    transform: [{ translateY: offset.value - lift.value + Math.max(0, drag.value) + Math.min(0, drag.value) * 0.25 }],
  }));
  const dim = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, offset.value / Math.max(1, sheetH.value)) }));

  return (
    // On Android the modal's window is drawn under the status and navigation bars, as the app is
    // (edge to edge): otherwise the window starts below them while the heights here take the bars
    // off again, and a full sheet stopped about 90pt short of the mock's (Nov 7 2026).
    <Modal
      visible={shown}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={release}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <GestureHandlerRootView style={styles.fill}>
        <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: palette.overlay }, dim]}>
          <Backdrop onPress={onClose} label={t('revo.sheet.closeRevo')} />
        </Reanimated.View>
        <View style={styles.bottom} pointerEvents="box-none" onLayout={(e) => setFrameHeight(e.nativeEvent.layout.height)} testID={`${testID}-frame`}>
          <Reanimated.View
            accessibilityViewIsModal
            onAccessibilityEscape={onClose}
            style={[styles.sheet, { backgroundColor: palette.sheet, paddingBottom: cover > 0 ? REVO_KEYBOARD_PAD : Math.max(insets.bottom, 12) }, sheetStyle]}
            testID={testID}
          >
            {/* One soft glow, at the top where the line starts (left; right in Arabic), in the accent (none for Jade in dark,
                as on Home). Its box is narrower than a large phone's sheet, so it fades to nothing at the side it ends in. */}
            {glow ? (
              <Svg pointerEvents="none" style={styles.glow} width={420} height={260}>
                <Defs>
                  <RadialGradient id="revoGlow" cx={I18nManager.isRTL ? '80%' : '20%'} cy="0%" rx="80%" ry="100%">
                    <Stop offset="0" stopColor={glow.color} stopOpacity={glow.opacity} />
                    <Stop offset="1" stopColor={glow.color} stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Rect x="0" y="0" width={420} height={260} fill="url(#revoGlow)" />
              </Svg>
            ) : null}
            <GestureDetector gesture={pan}>
              <View
                collapsable={false}
                style={styles.grab}
                accessible
                accessibilityRole="button"
                accessibilityLabel={full ? t('common.close') : t('revo.sheet.closeExpand')}
                accessibilityActions={[
                  { name: 'activate', label: t('common.close') },
                  { name: 'increment', label: t('revo.sheet.expand') },
                ]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === 'increment') onFullChange(true);
                  else onClose();
                }}
                testID={`${testID}-handle`}
              >
                <View style={[styles.handle, { backgroundColor: palette.handle }]} />
              </View>
            </GestureDetector>
            <View style={styles.fill}>
              <ModalNest>{children}</ModalNest>
            </View>
          </Reanimated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: REVO_RADIUS,
    borderTopRightRadius: REVO_RADIUS,
    overflow: 'hidden',
  },
  glow: { position: 'absolute', top: 0, left: 0 },
  grab: { alignItems: 'center', paddingTop: 10, paddingBottom: 8 },
  handle: { width: layoutV2.handle.width, height: layoutV2.handle.height, borderRadius: layoutV2.handle.height / 2 },
});
