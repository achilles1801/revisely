// One line, always: never cut, never wrapped (ACT-45; Majd, Nov 29 2026: "please make sure this can never happen ... just make
// sure the text there doesnt exceed that limit and mess up the formatting"). It is a ladder of whole phrases, the longest first
// (lib/fittingLine), and shows the longest that fits. The phone measures: the room, and each phrase as it draws it, out of
// sight, so any font, text size, bold text or language counts. Until it knows (the first frame) the line keeps its place,
// unseen, so nothing moves and no phrase shows that won't stay.

import React, { useCallback, useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { typeV2 } from '../../theme/v2';
import { fittingLine, type Ladder } from '../../lib/fittingLine';
import { ChromeText } from './ChromeText';

export function FittingLine({
  lines,
  color,
  style = typeV2.meta,
  room: given,
  containerStyle,
  testID,
  ...text
}: {
  lines: Ladder;
  color: string;
  /** How it is drawn (13 pt grey words without one). */
  style?: StyleProp<TextStyle>;
  /** The room it has, where its container is as wide as its words (a fact in a line of facts); else the container's width. */
  room?: number | null;
  containerStyle?: StyleProp<ViewStyle>;
  testID?: string;
} & Pick<TextProps, 'accessibilityRole' | 'accessibilityLabel' | 'accessibilityActions' | 'accessibilityHint'> & { onAccessibilityAction?: (e: AccessibilityActionEvent) => void }) {
  const [measuredRoom, setRoom] = useState<number | null>(null);
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({});
  const measured = useCallback((line: string, width: number) => {
    setWidths((w) => (w[line] === width ? w : { ...w, [line]: width }));
  }, []);
  const room = given === undefined ? measuredRoom : given;
  const shown = fittingLine(lines, room, (line) => widths[line]);
  return (
    <View style={containerStyle} onLayout={(e) => setRoom(e.nativeEvent.layout.width)} testID={testID ? `${testID}-room` : undefined}>
      <ChromeText style={[style, { color }, shown === null && styles.unseen]} numberOfLines={1} testID={testID} {...text}>
        {shown ?? lines[0]}
      </ChromeText>
      {lines.length > 1 ? (
        // Each phrase with all the room it wants, drawn nowhere: how wide the phone makes it.
        <View style={styles.away} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.wide}>
            {lines.map((line) => (
              <ChromeText
                key={line}
                style={[style, styles.alone]}
                numberOfLines={1}
                onLayout={(e) => measured(line, e.nativeEvent.layout.width)}
                testID={testID ? `${testID}-phrase` : undefined}
              >
                {line}
              </ChromeText>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  unseen: { opacity: 0 },
  away: { position: 'absolute', top: 0, start: 0, width: 0, height: 0, overflow: 'hidden', opacity: 0 },
  wide: { position: 'absolute', top: 0, start: 0, width: 4000 },
  alone: { alignSelf: 'flex-start' },
});
