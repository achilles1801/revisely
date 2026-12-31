import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../context/ThemeContext';
import { useReduceMotion } from '../../design/motion';
import { Backdrop } from '../Backdrop';
import { layoutV2, radiusV2, typeV2 } from '../../theme/v2';
import { Tap } from './Tap';
import { createModalNest, ModalNest, useInsideModal, useModalTurn, useNestHolding, useUpInModal } from './modalTurn';
import { StringLights } from '../ramadan/StringLights';
import { useRamadanDecor } from '../ramadan/quiet';
import { Ionicons } from '@expo/vector-icons';
import { t } from '../../i18n';

/**
 * iOS: how long a closed sheet waits for its modal to report it has gone (onDismiss, normally a few
 * ms) before it replaces the modal with a fresh one. A modal whose dismissal never completes would otherwise
 * stay over the screen, invisible, taking every touch.
 */
export const DISMISS_FALLBACK_MS = 1000;

// E2E builds log when a sheet's native modal is presented and dismissed (lib/e2e/screens); every
// other build drops this (the bundler inlines the variable).
const e2eModal =
  process.env.EXPO_PUBLIC_E2E === '1' ? (require('../../lib/e2e/screens') as typeof import('../../lib/e2e/screens')).sayModal : undefined;
// And what its slide does: start, end, keyboard events, renders, layout, where it measures (lib/e2e/screens' saySheet).
const e2eSheet =
  process.env.EXPO_PUBLIC_E2E === '1' ? (require('../../lib/e2e/screens') as typeof import('../../lib/e2e/screens')).saySheet : undefined;
/** An Animated value's JS-side value (E2E logs only): with the native driver it stays at the start until the slide ends. */
const jsValue = (value: Animated.Value) => Math.round((value as unknown as { __getValue(): number }).__getValue() * 1000) / 1000;

/** A button in a sheet's header: text ("Cancel", "Save") or an icon (✕, ▶). */
export interface SheetHeaderAction {
  /** Its text, or for an icon its accessibility label. */
  label: string;
  /** Show this icon instead of the text. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** The icon in a round primary button (the sheet's main action). */
  round?: boolean;
  onPress: () => void;
  /** The confirming action: semibold. */
  strong?: boolean;
  /** In the accent's text colour (Activity's add sheets: Add); a disabled one is grey. */
  accent?: boolean;
  disabled?: boolean;
  testID?: string;
}

/** A drag down this far, or 30% of the sheet if that is less, closes it. */
export const DISMISS_DISTANCE = 120;
/** A downward fling this fast (pt/s) closes it, however short. */
export const DISMISS_VELOCITY = 800;
const SPRING_BACK = { damping: 22, stiffness: 320, mass: 0.8 };

/** With the keyboard up, the room kept between the sheet's top and the status bar (pt). */
export const KEYBOARD_TOP_GAP = 8;

/**
 * The tallest a sheet may be: 90% of the window, and with the keyboard up, what is left above the keyboard
 * under the status bar (SHEET-2). The keyboard's lift (KeyboardAvoidingView) used to push a tall sheet's
 * header, Cancel and Add, under the status bar, where no tap reached them (the Note sheet with a long note,
 * Nov 26 2026). Its content shrinks instead: a text field scrolls inside itself.
 */
export function sheetMaxHeight(windowHeight: number, keyboardHeight: number, topInset: number): number {
  const most = windowHeight * 0.9;
  if (keyboardHeight <= 0) return most;
  return Math.max(0, Math.min(most, windowHeight - keyboardHeight - topInset - KEYBOARD_TOP_GAP));
}

/** How tall the keyboard is while it is up over a sheet with a text field (`on`); 0 otherwise. */
function useKeyboardHeight(on: boolean): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!on) return;
    const ios = Platform.OS === 'ios';
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setHeight(e?.endCoordinates?.height ?? 0)),
      // The predictive bar coming or going moves the keyboard's top while it stays up.
      ...(ios ? [Keyboard.addListener('keyboardWillChangeFrame', (e) => e?.endCoordinates?.height && setHeight(e.endCoordinates.height))] : []),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [on]);
  return on ? height : 0;
}

/** Whether a drag of the handle or header that ended here closes the sheet. */
export function shouldDismiss(translationY: number, velocityY: number, sheetHeight: number): boolean {
  'worklet';
  const threshold = Math.min(DISMISS_DISTANCE, (sheetHeight > 0 ? sheetHeight : 400) * 0.3);
  return translationY > threshold || (velocityY > DISMISS_VELOCITY && translationY > 12);
}

/**
 * The new design's sheet: slides up over a dimmed backdrop, with a grab handle,
 * a centred 18pt title over a hairline (optionally Cancel and Save on either
 * side), the content, and an optional full-width bar at the foot (Cancel, Done).
 * Every sheet in the new design is one; menus are ActionSheet, built on it.
 *
 * The backdrop is the sheet's sibling, never around it, so content can scroll
 * (CLAUDE.md, UI traps). `onHidden` runs once the sheet is fully gone (iOS:
 * when the modal has been dismissed), for whatever must wait for that.
 *
 * One sheet at a time (modalTurn): asked to show while another sheet is up or
 * still going, it waits until that one has gone. iOS refuses a second modal,
 * and the refused one's host then took every touch on Home (Nov 9 2026). A
 * sheet opened from inside another sheet's content shows over it at once.
 * A sheet closed while one inside it is still up keeps its (empty) modal until
 * that one has gone: iOS, asked to dismiss a modal presenting another, dismisses
 * only the other, and left the prayer sheet over the Voice screen (Dec 17 2026).
 *
 * It closes three ways: a tap on the backdrop, a drag of the handle or the
 * header down (it follows the finger and the backdrop fades with it; past
 * DISMISS_DISTANCE or a fling it goes, otherwise it springs back), and for
 * VoiceOver the handle ("Close") or the escape gesture. Only the handle and
 * the header start a drag, so the content's scroll views and pickers keep theirs.
 */
/** What a sheet takes. */
export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** A small mark beside the title (Activity's add sheets: the block's mark). */
  titleMark?: React.ReactNode;
  /** The hairline under the header: inside the gutter (the default), edge to edge, or none. */
  headerRule?: 'inset' | 'full' | 'none';
  message?: string;
  /** Caps how far the message grows with Dynamic Type (a header line, like the title). */
  messageMaxScale?: number;
  left?: SheetHeaderAction;
  right?: SheetHeaderAction;
  children?: React.ReactNode;
  /** A full-width bar at the bottom (e.g. "Cancel", "Done"). */
  footer?: { label: string; onPress: () => void; testID?: string };
  /**
   * Kept under the scrolling content, always on screen: a sheet's own main action (the recite notice's "I understand"
   * at the largest text, where it sat at the end of a long scroll on an SE).
   */
  pinned?: React.ReactNode;
  /** Wrap the content in a scroll view (bounded by the sheet's max height). */
  scroll?: boolean;
  /** Lift the sheet above the keyboard (sheets with a text field). */
  keyboard?: boolean;
  onShow?: () => void;
  onHidden?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * A sheet never opened costs nothing (BEHAVIOUR.md SHEET-5): its insides (the modal's turn, the gesture, the shared
 * values and animated styles, about 3 ms each on an Android phone) are made the first time it is shown, and stay from
 * then on, so closing and opening again work exactly as before. A screen holds a sheet for everything it can open
 * (Settings: about twenty on every page), and made them all each time it was pushed.
 */
export function Sheet(props: SheetProps) {
  const wanted = useRef(props.visible);
  if (props.visible) wanted.current = true;
  return wanted.current ? <SheetInside {...props} /> : null;
}

function SheetInside({
  visible,
  onClose,
  title,
  titleMark,
  headerRule = 'inset',
  message,
  messageMaxScale,
  left,
  right,
  children,
  footer,
  pinned,
  scroll = false,
  keyboard = false,
  onShow,
  onHidden,
  contentStyle,
  testID,
}: SheetProps) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const ramadanLights = useRamadanDecor();
  const { height } = useWindowDimensions();
  const keyboardHeight = useKeyboardHeight(keyboard);
  // Shown only once it has its turn: no other sheet up or still going.
  const nested = useInsideModal();
  const { turn, release } = useModalTurn(visible, nested);
  const [shown, setShown] = useState(false);
  // iOS: closed, and waiting for the modal to report it has gone (onDismiss).
  const [dismissing, setDismissing] = useState(false);
  // A fresh modal in place of one whose dismissal never reported back (the fallback below).
  const [modalKey, setModalKey] = useState(0);
  // The sheets up inside this one's content: its modal stays until they have gone (SHEET-1).
  const nest = useRef(createModalNest()).current;
  const holding = useNestHolding(nest);
  // And this one, up inside another's (from presenting until it has gone).
  useUpInModal(shown || dismissing);
  const progress = useRef(new Animated.Value(0)).current;
  const hiddenRef = useRef(onHidden);
  hiddenRef.current = onHidden;
  const visibleRef = useRef(turn);
  visibleRef.current = turn;
  const reduceMotion = useReduceMotion();

  // E2E builds: what the slide does, for a sheet that ends up out of place (saySheet).
  const sheetRef = useRef<View>(null);
  const slideStart = useRef(0);
  if (e2eSheet && (shown || turn)) e2eSheet(testID, `render turn=${turn} shown=${shown} kb=${keyboardHeight} js=${jsValue(progress)}`); // i18n-ignore (E2E log)
  useEffect(() => {
    if (!e2eSheet || !keyboard) return;
    const events = ['keyboardWillShow', 'keyboardDidShow', 'keyboardWillChangeFrame', 'keyboardDidChangeFrame', 'keyboardWillHide', 'keyboardDidHide'] as const;
    const subs = events.map((name) =>
      Keyboard.addListener(name, (e) =>
        e2eSheet(testID, `${name} h=${e?.endCoordinates?.height ?? '?'} y=${e?.endCoordinates?.screenY ?? '?'} ms=${e?.duration ?? '?'} +${Date.now() - slideStart.current}ms js=${jsValue(progress)}`),
      ),
    );
    return () => subs.forEach((s) => s.remove());
  }, [keyboard, testID, progress]);
  const measure = useCallback(
    (when: string) =>
      sheetRef.current?.measureInWindow((x, y, w, h) => e2eSheet?.(testID, `measured ${when}: y=${Math.round(y)} h=${Math.round(h)} js=${jsValue(progress)}`)), // i18n-ignore (E2E log)
    [testID, progress],
  );

  // Gone: the turn passes on and onHidden runs, once per close. A dismissal reported while the
  // sheet is wanted again is an old one (it was opened again before it had gone).
  const finishedRef = useRef(true);
  const finish = useCallback(() => {
    if (finishedRef.current || visibleRef.current) return;
    finishedRef.current = true;
    setDismissing(false);
    release();
    hiddenRef.current?.();
  }, [release]);

  // The drag of the handle or header, on the UI thread.
  const drag = useSharedValue(0);
  const sheetHeight = useSharedValue(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dragClose = useCallback(() => {
    closeRef.current();
    // A sheet whose owner keeps it open comes back up rather than staying away.
    setTimeout(() => {
      if (visibleRef.current) drag.value = withSpring(0, SPRING_BACK);
    }, 400);
  }, [drag]);
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-10, 10])
        .failOffsetX([-24, 24])
        .onUpdate((e) => {
          drag.value = Math.max(0, e.translationY);
        })
        .onEnd((e) => {
          if (shouldDismiss(e.translationY, e.velocityY, sheetHeight.value)) {
            drag.value = withTiming(sheetHeight.value + 40, { duration: 180 });
            runOnJS(dragClose)();
          } else {
            drag.value = reduceMotion ? withTiming(0, { duration: 120 }) : withSpring(0, SPRING_BACK);
          }
        })
        .withTestId(`${testID ?? 'sheet'}-drag`),
    [drag, sheetHeight, dragClose, reduceMotion, testID],
  );
  const dragged = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value }] }));
  const dimmed = useAnimatedStyle(() => ({
    opacity: 1 - Math.min(1, drag.value / Math.max(1, sheetHeight.value)),
  }));

  // A sheet with a text field slides on the JS thread, so its view's props always say where it is (SHEET-2). Its size
  // changes as it slides in, with the keyboard (its maxHeight and foot, above). On iOS a view whose size changes takes its
  // transform again from its props (RCTViewComponentView's updateLayoutMetrics). With the native driver, the keyboard's render
  // could commit after the 260 ms slide had ended on the UI thread but before JS heard it ended (E2E logs: at +283 to +2893 ms,
  // the value still 0 in JS): the resize put the view back at the slide's start, and the end's update no longer reaches a
  // transform Animated has moved. JS measured the sheet in place (y 333) while the view sat 0.6 of the screen down, under the
  // keys, the day dimmed and its Add out of reach (iOS E2E, 05-daily-log, 5 of 24 runs without this, none of 24 with it
  // in that state, Dec 16 2026). The other sheets keep the native driver, smoother when the JS thread is busy: no keyboard resizes them as they slide.
  const nativeSlide = !keyboard;

  useEffect(() => {
    if (turn) {
      // Reopened while going: this close is called off.
      finishedRef.current = false;
      setDismissing(false);
      drag.value = 0;
      setShown(true);
      slideStart.current = Date.now();
      e2eSheet?.(testID, `slide in start js=${jsValue(progress)}`); // i18n-ignore (E2E log)
      Animated.timing(progress, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: nativeSlide,
      }).start(
        e2eSheet
          ? (result) => {
              e2eSheet(testID, `slide in end finished=${result.finished} value=${(result as { value?: number }).value ?? '?'} +${Date.now() - slideStart.current}ms js=${jsValue(progress)}`); // i18n-ignore (E2E log)
              setTimeout(() => measure('300ms after the slide'), 300); // i18n-ignore (E2E log)
              setTimeout(() => measure('2s after the slide'), 2000); // i18n-ignore (E2E log)
            }
          : undefined,
      );
    } else if (shown) {
      e2eSheet?.(testID, `slide out start js=${jsValue(progress)}`); // i18n-ignore (E2E log)
      Animated.timing(progress, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: nativeSlide,
      }).start(({ finished }) => {
        e2eSheet?.(testID, `slide out end finished=${finished}`); // i18n-ignore (E2E log)
        // Reopened before it had gone: the opening animation took over. Any
        // other interruption still closes it, so no invisible sheet is left
        // holding the touches.
        if (!finished && visibleRef.current) return;
        setShown(false);
        // iOS: once the modal has been dismissed (its onDismiss, or the fallback).
        if (Platform.OS !== 'ios') finish();
        else if (!finishedRef.current) setDismissing(true);
      });
    }
    // Only the turn drives the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  // Not wanted and fully gone (or never shown: closed while waiting for its turn): hold nothing.
  useEffect(() => {
    if (!visible && !shown && !dismissing && !holding) release();
  }, [visible, shown, dismissing, holding, release]);

  // iOS: a modal whose dismissal never reports back is replaced by a fresh one (which shows
  // nothing), so it can't stay over the screen; the turn passes on and onHidden runs as if it had.
  // Counted from when it is asked to go: not while a sheet inside it keeps it up.
  useEffect(() => {
    if (!dismissing || holding) return;
    const timer = setTimeout(() => {
      e2eModal?.(testID, 'replaced');
      setModalKey((k) => k + 1);
      finish();
    }, DISMISS_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [dismissing, holding, finish, testID]);

  // One node for the sheet's whole life: a new one each render gives the view a new animated-props node each time.
  const translateY = useMemo(() => progress.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] }), [progress, height]);
  const hasHeader = !!(title || left || right);

  const sheet = (
    <View style={styles.bottom} pointerEvents="box-none">
      <Reanimated.View style={dragged}>
        <Animated.View
          ref={sheetRef}
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          onLayout={(e) => {
            sheetHeight.value = e.nativeEvent.layout.height;
            const { y, height: h } = e.nativeEvent.layout;
            e2eSheet?.(testID, `layout y=${Math.round(y)} h=${Math.round(h)} +${Date.now() - slideStart.current}ms js=${jsValue(progress)}`); // i18n-ignore (E2E log)
          }}
          style={[
            styles.sheet,
            {
              backgroundColor: palette.sheet,
              // With the keyboard up the home indicator is under it: no room kept for it between the content and the keys (SHEET-2).
              paddingBottom: keyboardHeight > 0 ? layoutV2.gutter : Math.max(insets.bottom, layoutV2.gutter),
              maxHeight: sheetMaxHeight(height, keyboardHeight, insets.top),
              transform: [{ translateY }],
            },
          ]}
          testID={testID}
        >
          {/* With the keyboard up, the sheet's colour runs on down behind it (SHEET-2): the screen never shows between the sheet
              and the keys, nor round the keyboard's rounded corners (iOS 26), whatever the keyboard draws over its top. */}
          {keyboardHeight > 0 ? (
            <View
              pointerEvents="none"
              style={[styles.underKeyboard, { height: keyboardHeight + radiusV2.sheet, backgroundColor: palette.sheet }]}
              testID={`${testID ?? 'sheet'}-under-keyboard`}
            />
          ) : null}
          {/* The Ramadan theme (THEME-4): string lights along the top edge, inside the rounded corners. Not over the
              reader or a session (RamadanQuiet). */}
          {ramadanLights ? <StringLights inset={radiusV2.sheet} testID="ramadan-sheet-lights" /> : null}
          {/* The handle and the header: drag them down to close. */}
          <GestureDetector gesture={pan}>
            <View collapsable={false} testID={`${testID ?? 'sheet'}-grab`}>
              <View
                style={styles.grab}
                accessible
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                accessibilityActions={[{ name: 'activate', label: t('common.close') }]}
                onAccessibilityAction={(e) => {
                  if (e.nativeEvent.actionName === 'activate') onClose();
                }}
                testID="sheet-handle"
              >
                <View style={[styles.handle, { backgroundColor: palette.handle }]} />
              </View>
              {hasHeader ? (
                <View
                  style={[
                    styles.header,
                    { borderBottomColor: palette.separator },
                    headerRule === 'full' && styles.headerFull,
                    headerRule === 'none' && styles.headerBare,
                  ]}
                >
                  <View style={[styles.side, styles.sideLeft]}>{left ? <HeaderButton action={left} /> : null}</View>
                  <View style={styles.titleWrap}>
                    {title && titleMark ? (
                      <View style={styles.titleRow}>
                        {titleMark}
                        <Text
                          style={[typeV2.sheetTitle, { color: palette.text }]}
                          accessibilityRole="header"
                          numberOfLines={1}
                          maxFontSizeMultiplier={1.4}
                        >
                          {title}
                        </Text>
                      </View>
                    ) : title ? (
                      <Text
                        style={[typeV2.sheetTitle, styles.center, { color: palette.text }]}
                        accessibilityRole="header"
                        numberOfLines={2}
                        maxFontSizeMultiplier={1.4}
                      >
                        {title}
                      </Text>
                    ) : null}
                    {message ? (
                      <Text
                        style={[typeV2.meta, styles.center, styles.message, { color: palette.secondary }]}
                        maxFontSizeMultiplier={messageMaxScale}
                      >
                        {message}
                      </Text>
                    ) : null}
                  </View>
                  <View style={[styles.side, styles.sideRight]}>{right ? <HeaderButton action={right} /> : null}</View>
                </View>
              ) : null}
            </View>
          </GestureDetector>
          {scroll ? (
            <ScrollView bounces={false} style={styles.scroll} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
              <ModalNest nest={nest}>{children}</ModalNest>
            </ScrollView>
          ) : (
            // Shrinks when the sheet is at its tallest (a text field then scrolls inside itself, SHEET-2).
            <View style={[styles.content, contentStyle]}>
              <ModalNest nest={nest}>{children}</ModalNest>
            </View>
          )}
          {pinned ? <ModalNest nest={nest}>{pinned}</ModalNest> : null}
          {footer ? (
            <Tap
              onPress={footer.onPress}
              accessibilityRole="button"
              accessibilityLabel={footer.label}
              style={[styles.footer, { backgroundColor: palette.fill }]}
              testID={footer.testID ?? 'sheet-footer'}
            >
              {/* Chrome, as the title and the header's buttons: at the largest text it was a seventh of an SE's screen. */}
              <Text style={[typeV2.button, styles.footerText, { color: palette.text }]} maxFontSizeMultiplier={1.4}>
                {footer.label}
              </Text>
            </Tap>
          ) : null}
        </Animated.View>
      </Reanimated.View>
    </View>
  );

  return (
    <Modal
      key={modalKey}
      // Gone from view, but presented while a sheet inside it is (SHEET-1).
      visible={shown || holding}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onShow={
        e2eModal
          ? () => {
              e2eModal(testID, 'shown');
              onShow?.();
            }
          : onShow
      }
      onDismiss={() => {
        e2eModal?.(testID, 'dismissed');
        finish();
      }}
    >
      {/* Gestures inside a native modal need their own root (iOS). */}
      <GestureHandlerRootView style={styles.fill}>
        <Reanimated.View style={[StyleSheet.absoluteFill, dimmed]}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: palette.overlay, opacity: progress }]}>
            <Backdrop onPress={onClose} label={t('common.close')} />
          </Animated.View>
        </Reanimated.View>
        {keyboard ? (
          // Padding on Android too: with edge-to-edge the modal's window isn't resized
          // for the keyboard, which covered the whole sheet (Send feedback).
          <KeyboardAvoidingView style={styles.fill} behavior="padding" pointerEvents="box-none">
            {sheet}
          </KeyboardAvoidingView>
        ) : (
          sheet
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

function HeaderButton({ action }: { action: SheetHeaderAction }) {
  const { palette } = useTheme();
  return (
    <Tap
      onPress={action.onPress}
      disabled={action.disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      style={[
        action.round && [styles.round, { backgroundColor: palette.primary }],
        action.disabled && { opacity: action.accent ? 0.7 : 0.4 },
      ]}
      testID={action.testID}
    >
      {action.icon ? (
        <Ionicons
          name={action.icon}
          size={action.round ? 18 : 24}
          color={action.round ? palette.onPrimary : palette.text}
          style={action.round && action.icon === 'play' ? styles.playNudge : undefined}
        />
      ) : (
        <Text
          style={[
            typeV2.menu,
            action.strong && styles.strong,
            { color: action.accent ? (action.disabled ? palette.secondary : palette.accentText) : palette.text },
          ]}
          maxFontSizeMultiplier={1.4}
        >
          {action.label}
        </Text>
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  // The play triangle looks centred a point to the right.
  playNudge: { marginLeft: 2 },
  fill: { flex: 1 },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: radiusV2.sheet,
    borderTopRightRadius: radiusV2.sheet,
    paddingHorizontal: layoutV2.gutter,
  },
  // The handle's touch area: the full width, a little taller than it looks.
  grab: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  handle: {
    width: layoutV2.handle.width,
    height: layoutV2.handle.height,
    borderRadius: layoutV2.handle.height / 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: layoutV2.hairline,
    marginBottom: 6,
  },
  // Edge to edge: out over the sheet's gutter, the buttons kept in it.
  headerFull: { marginHorizontal: -layoutV2.gutter, paddingHorizontal: layoutV2.gutter },
  headerBare: { borderBottomWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  side: { width: 72, flexDirection: 'row' },
  sideLeft: { justifyContent: 'flex-start' },
  sideRight: { justifyContent: 'flex-end' },
  titleWrap: { flex: 1 },
  center: { textAlign: 'center' },
  message: { marginTop: 4 },
  strong: { fontWeight: '600' },
  scroll: { flexGrow: 0 },
  // Under the sheet's foot, as wide as the sheet (its gutter too).
  underKeyboard: { position: 'absolute', left: 0, right: 0, top: '100%' },
  content: { flexShrink: 1 },
  footer: { borderRadius: radiusV2.cancel, paddingVertical: 15, marginTop: 12, alignItems: 'center' },
  footerText: { fontSize: 16 },
});
