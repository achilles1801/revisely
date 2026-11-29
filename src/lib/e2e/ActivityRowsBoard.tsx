// E2E builds only: Activity's rows at the longest they can be (./activityRowCases; BEHAVIOUR.md ACT-37), drawn by the real
// rows, a few to a page, at the phone's width and at 320 pt (a zoomed SE), in the app's language. Flow 27 takes a screenshot of
// each page: what rowValuesFit.test measures, as a phone draws it.
//
// It also measures the rows' own words as the phone draws them, each alone on a line as wide as it wants, and writes them to
// the app's log ("[e2e] row-width meta@13 97.30 <text>"): the widths jest/textWidth and jest/arabicWidth stand in for.

import React, { useMemo, useState } from 'react';
import { PixelRatio, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { SectionRow } from '../../components/activity/SectionRow';
import { RamadanRow } from '../../components/ramadan/RamadanRow';
import { Tap } from '../../components/v2/Tap';
import { typeV2 } from '../../theme/v2';
import { longestRowCases, type RowCase } from './activityRowCases';

const A_PAGE = 4;
const NARROW = 320;

function pagesOf(cases: RowCase[], width: number): { cases: RowCase[]; width: number }[] {
  const out: { cases: RowCase[]; width: number }[] = [];
  for (let i = 0; i < cases.length; i += A_PAGE) out.push({ cases: cases.slice(i, i + A_PAGE), width });
  return out;
}

const STYLES = {
  'title@17': { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  'figure@20': { fontSize: 20, lineHeight: 24, fontWeight: '700' },
  'meta@13': { ...typeV2.meta },
} as const;

/** Each text on a line of its own with all the room it wants, its width to the log. Off the screen. */
function Measured({ cases }: { cases: RowCase[] }) {
  const texts = useMemo(() => {
    const out = new Map<string, { style: keyof typeof STYLES; text: string }>();
    const add = (style: keyof typeof STYLES, text: string | null) => text && out.set(`${style}|${text}`, { style, text });
    for (const c of cases) {
      add('title@17', c.name);
      add('figure@20', c.figure);
      add('meta@13', c.unit);
      add('meta@13', c.line);
    }
    return [...out.values()];
  }, [cases]);
  return (
    <View style={styles.measured} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {texts.map(({ style, text }) => (
        <Text
          key={`${style}|${text}`}
          style={[STYLES[style], styles.alone]}
          maxFontSizeMultiplier={1.4}
          onTextLayout={(e) => {
            const { lines } = e.nativeEvent;
            // eslint-disable-next-line no-console
            console.log(`[e2e] row-width ${style} ×${PixelRatio.getFontScale().toFixed(2)} ${lines.map((l) => l.width.toFixed(2)).join('+')} ${text}`);
          }}
        >
          {text}
        </Text>
      ))}
    </View>
  );
}

export function ActivityRowsBoard() {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const cases = useMemo(() => longestRowCases(), []);
  const pages = useMemo(() => [...pagesOf(cases, width), ...(width > NARROW ? pagesOf(cases, NARROW) : [])], [cases, width]);
  const [at, setAt] = useState(0);
  const page = pages[at];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg }]} testID="activity-rows-board">
      <View style={styles.head}>
        <Text style={[typeV2.meta, { color: palette.secondary }]} allowFontScaling={false} testID="activity-rows-page">
          {`rows ${at + 1} of ${pages.length} · ${Math.round(page.width)} pt`}
        </Text>
        {/* None on the last page: the flow stops there. */}
        {at < pages.length - 1 ? (
          <Tap onPress={() => setAt(at + 1)} accessibilityRole="button" testID="activity-rows-next" style={styles.next}>
            <Text style={[typeV2.meta, { color: palette.text }]} allowFontScaling={false}>
              Next
            </Text>
          </Tap>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={styles.list}>
        <View style={{ width: page.width, borderColor: palette.separator, borderEndWidth: page.width < width ? StyleSheet.hairlineWidth : 0 }}>
          {page.cases.map((c, i) =>
            c.month ? (
              <RamadanRow key={i} month={c.month} onPress={() => undefined} />
            ) : (
              <SectionRow key={i} title={c.name} line={c.line} figure={c.figure} unit={c.unit} red={c.red} onPress={() => undefined} testID={`board-row-${i}`} />
            ),
          )}
        </View>
      </ScrollView>
      <Measured cases={cases} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 60, paddingHorizontal: 16, paddingBottom: 8 },
  next: { paddingVertical: 8, paddingHorizontal: 16 },
  list: { paddingBottom: 40 },
  measured: { position: 'absolute', top: 0, start: 4000, width: 4000, opacity: 0 },
  alone: { alignSelf: 'flex-start' },
});
