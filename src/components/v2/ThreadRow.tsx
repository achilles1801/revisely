import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { layoutV2, markV2, typeV2 } from '../../theme/v2';
import { CHROME_SCALE, useLargeText } from './NameValue';
import { Tap } from './Tap';
import { t } from '../../i18n';

/**
 * One row of a feed, the way a post sits in a thread: a mark on the left, a
 * name with its metadata and a ⋯ menu, the body, then actions.
 *
 *   depth 0 → a top-level row (40pt mark, 16pt vertical padding);
 *   depth 1 → a reply (36pt mark, 12pt).
 *
 * Rows of one thread are joined by a 2pt line through their marks: the row
 * above draws `lineBelow`, the one below `lineAbove`. A hairline separator
 * closes the thread.
 */
export function ThreadRow({
  mark,
  depth = 0,
  name,
  nameAfter,
  meta,
  metaBelow = false,
  onMeta,
  metaLabel,
  figure,
  headerMaxScale,
  wraps = false,
  onMenu,
  menuLabel = t('common.more'),
  onLongPress,
  a11yActions,
  onA11yAction,
  lineAbove,
  lineBelow,
  separator = true,
  separatorTestID,
  onPress,
  accessibilityLabel,
  children,
  footer,
  testID,
}: {
  mark: React.ReactNode;
  depth?: 0 | 1;
  name: string;
  /** Beside the name, before the metadata (e.g. the Arabic name). */
  nameAfter?: React.ReactNode;
  meta?: string;
  /** The metadata on its own line under the name (the Activity blocks). */
  metaBelow?: boolean;
  /** A tap on the metadata beside the name opens something (Home's streak, its sheet: HOME-18), named for VoiceOver. */
  onMeta?: () => void;
  metaLabel?: string;
  /** A figure on the right of the header ("18 of 20"). */
  figure?: React.ReactNode;
  /** Caps how far the name and metadata grow with Dynamic Type. */
  headerMaxScale?: number;
  /**
   * A list's row (All activity, Last revised; TEXT-1): its text stops growing at 1.4×, the metadata goes under the name where
   * both don't fit, and at large text neither is cut (the name and the line under it wrap).
   */
  wraps?: boolean;
  onMenu?: () => void;
  menuLabel?: string;
  /** Holding the header opens the caller's menu; the same actions are VoiceOver custom actions. */
  onLongPress?: () => void;
  a11yActions?: { name: string; label: string }[];
  onA11yAction?: (name: string) => void;
  lineAbove?: boolean;
  lineBelow?: boolean;
  separator?: boolean;
  /** The hairline's own testID, where a test looks for it (Home's Today post, HOME-6). */
  separatorTestID?: string;
  /** The whole row opens something (its inner buttons still work). */
  onPress?: () => void;
  accessibilityLabel?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  testID?: string;
}) {
  const { palette } = useTheme();
  const large = useLargeText() && wraps;
  const maxScale = headerMaxScale ?? (wraps ? CHROME_SCALE : undefined);
  const pad = depth === 0 ? layoutV2.rowPad : layoutV2.nestedPad;
  const line = { width: layoutV2.threadLine, backgroundColor: palette.separator, borderRadius: 1 };

  const nameText = (
    <Text style={[typeV2.name, styles.name, { color: palette.text }]} numberOfLines={large ? undefined : 1} maxFontSizeMultiplier={maxScale}>
      {name}
    </Text>
  );
  const metaWords =
    meta && !metaBelow ? (
      <Text
        style={[typeV2.meta, wraps ? null : styles.meta, { color: palette.secondary }]}
        numberOfLines={1}
        maxFontSizeMultiplier={maxScale}
        testID={wraps ? 'row-meta' : undefined}
      >
        {meta}
      </Text>
    ) : null;
  const metaText =
    metaWords && onMeta ? (
      <Tap onPress={onMeta} hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }} accessibilityRole="button" accessibilityLabel={metaLabel ?? meta} style={styles.metaTap} testID="row-meta-tap">
        {metaWords}
      </Tap>
    ) : (
      metaWords
    );
  const headerWords = wraps ? (
    <View style={styles.wrapped} testID="row-words">
      {nameText}
      {nameAfter}
      {metaText}
    </View>
  ) : (
    <>
      {nameText}
      {nameAfter}
      {metaText}
    </>
  );

  const body = (
    <>
      <View style={styles.markCol}>
        <View style={{ height: pad, alignItems: 'center' }}>
          {lineAbove ? <View style={[line, styles.lineAbove]} testID="thread-line" /> : null}
        </View>
        {mark}
        {lineBelow ? <View style={[line, styles.lineBelow]} testID="thread-line" /> : null}
      </View>
      <View style={[styles.content, { paddingTop: pad, paddingBottom: pad }]}>
        {onLongPress || a11yActions ? (
          <Tap
            onLongPress={onLongPress}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityActions={a11yActions}
            onAccessibilityAction={(e) => onA11yAction?.(e.nativeEvent.actionName)}
            style={styles.header}
          >
          {headerWords}
          <View style={styles.spacer} />
          {figure ? <View style={styles.figure}>{figure}</View> : null}
          {onMenu ? (
            <Tap
              onPress={onMenu}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={menuLabel}
              style={styles.menu}
              testID={testID ? `${testID}-menu` : undefined}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={palette.secondary} />
            </Tap>
          ) : null}
          </Tap>
        ) : (
        <View style={styles.header}>
          {headerWords}
          <View style={styles.spacer} />
          {figure ? <View style={styles.figure}>{figure}</View> : null}
          {onMenu ? (
            <Tap
              onPress={onMenu}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={menuLabel}
              style={styles.menu}
              testID={testID ? `${testID}-menu` : undefined}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={palette.secondary} />
            </Tap>
          ) : null}
        </View>
        )}
        {meta && metaBelow ? (
          // Under the name, flush with it: `styles.meta`'s margin is for the meta beside the name.
          <Text style={[typeV2.meta, { color: palette.secondary }]} numberOfLines={large ? undefined : 1} maxFontSizeMultiplier={maxScale}>
            {meta}
          </Text>
        ) : null}
        {children}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </View>
    </>
  );

  return (
    <View>
      {onPress ? (
        <Tap
          onPress={onPress}
          pressedOpacity={0.7}
          style={styles.row}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityActions={onMenu ? [{ name: 'menu', label: menuLabel }] : undefined}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'menu' && onMenu?.()}
          testID={testID}
        >
          {body}
        </Tap>
      ) : (
        <View style={styles.row} testID={testID}>
          {body}
        </View>
      )}
      {separator ? (
        <View style={{ height: layoutV2.hairline, backgroundColor: palette.separator }} testID={separatorTestID} />
      ) : null}
    </View>
  );
}

/** A thread's body text: the first line in ink, the rest secondary. */
export function RowText({
  children,
  secondary,
  numberOfLines,
  maxScale,
  style,
}: {
  children: React.ReactNode;
  secondary?: boolean;
  numberOfLines?: number;
  /** Caps how far it grows with Dynamic Type. */
  maxScale?: number;
  style?: object;
}) {
  const { palette } = useTheme();
  return (
    <Text
      style={[typeV2.body, { color: secondary ? palette.secondary : palette.text }, style]}
      numberOfLines={numberOfLines}
      maxFontSizeMultiplier={maxScale}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  figure: { marginLeft: 8 },
  row: { flexDirection: 'row', paddingHorizontal: layoutV2.gutter },
  markCol: { width: markV2.top, alignItems: 'center' },
  lineAbove: { flex: 1, marginBottom: 4 },
  lineBelow: { flex: 1, marginTop: 4 },
  content: { flex: 1, marginLeft: layoutV2.markGap, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 20, marginBottom: 2 },
  name: { flexShrink: 1 },
  meta: { marginLeft: 6, flexShrink: 0 },
  metaTap: { flexShrink: 0 },
  // The name, then when it was: side by side where both fit, else under it (TEXT-1). Centred, as the header lines them up, so
  // Home's Recent sessions, the same rows, are to the pixel what they were.
  wrapped: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  spacer: { flex: 1 },
  menu: { paddingLeft: 8 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 },
});
