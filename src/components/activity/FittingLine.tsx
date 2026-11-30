// An Activity row's grey line: one line, always (ACT-37; Majd, Nov 29 2026: "please make sure this can never happen ... just make
// sure the text there doesnt exceed that limit and mess up the formatting"). It is a ladder of whole phrases, the longest first
// (lib/activityRowValues), and shows the longest that fits. The phone measures: the room, and each phrase as it draws it, out
// of sight, so any font, text size, bold text or language counts. Until it knows (the first frame) the line keeps its place,
// unseen, so nothing moves and no phrase shows that won't stay.

import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { typeV2 } from '../../theme/v2';
import { fittingLine, type Ladder } from '../../lib/activityRowValues';
import { ChromeText } from './ChromeText';

export function FittingLine({ lines, color, testID }: { lines: Ladder; color: string; testID?: string }) {
  const [room, setRoom] = useState<number | null>(null);
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({});
  const measured = useCallback((line: string, width: number) => {
    setWidths((w) => (w[line] === width ? w : { ...w, [line]: width }));
  }, []);
  const shown = fittingLine(lines, room, (line) => widths[line]);
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} testID={testID ? `${testID}-room` : undefined}>
      <ChromeText style={[typeV2.meta, { color }, shown === null && styles.unseen]} numberOfLines={1} testID={testID}>
        {shown ?? lines[0]}
      </ChromeText>
      {lines.length > 1 ? (
        // Each phrase with all the room it wants, drawn nowhere: how wide the phone makes it.
        <View style={styles.away} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.wide}>
            {lines.map((line) => (
              <ChromeText
                key={line}
                style={[typeV2.meta, styles.alone]}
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
