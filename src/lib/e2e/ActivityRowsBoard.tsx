// E2E builds only: Activity's rows at the longest they can be (./activityRowCases; BEHAVIOUR.md ACT-37), drawn by the real
// rows, a few to a page, at the phone's width and at 320 pt (a zoomed SE), in the app's language. Flow 27 takes a screenshot of
// each page: what rowValuesFit.test measures, as a phone draws it.
//
// It also draws each word and figure of them alone, off the screen, and works out from the widths the phone drew whether any row
// would be cut: "fits", or what doesn't (`activity-rows-fit`, which the flow checks). What a test can only measure with a
// stand-in for the phone's font (jest/textWidth, jest/arabicWidth).

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { SectionRow } from '../../components/activity/SectionRow';
import { RamadanRow } from '../../components/ramadan/RamadanRow';
import { Tap } from '../../components/v2/Tap';
import { typeV2 } from '../../theme/v2';
import { figureStyle, longestRowCases, nameStyle, rowCuts, rowFit, type RowCase, type RowStyle } from './activityRowCases';

// Six of the tallest rows fit an SE's screen at the largest text.
const A_PAGE = 6;
const NARROW = 320;

function pagesOf(cases: RowCase[], width: number): { cases: RowCase[]; width: number }[] {
  const out: { cases: RowCase[]; width: number }[] = [];
  for (let i = 0; i < cases.length; i += A_PAGE) out.push({ cases: cases.slice(i, i + A_PAGE), width });
  return out;
}

const STYLES = {
  'row@15': { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  'gold@16': { fontSize: 16, lineHeight: 21, fontWeight: '600' },
  'figure@16': { fontSize: 16, lineHeight: 22, fontWeight: '700', letterSpacing: -0.2 },
  'figure@17': { fontSize: 17, lineHeight: 23, fontWeight: '700', letterSpacing: -0.2 },
  'meta@13': { ...typeV2.meta },
} as const;

/**
 * Each word and figure on a line of its own with all the room it wants, off the screen: how wide the phone draws it. Once all
 * are drawn, what of any row would be cut, at the phone's width and at 320 pt (`rowCuts`, half a point allowed).
 */
function Measured({ cases, widths, onDone }: { cases: RowCase[]; widths: number[]; onDone: (cuts: string[]) => void }) {
  const scale = Math.min(Math.max(useWindowDimensions().fontScale, 1), 1.4);
  const texts = useMemo(() => {
    const out = new Map<string, { style: RowStyle; text: string }>();
    const add = (style: RowStyle, text: string | null) => text && out.set(`${style}|${text}`, { style, text });
    for (const c of cases) {
      add(nameStyle(c), c.name);
      add(figureStyle(c), c.figure);
      add('meta@13', c.unit);
    }
    return [...out.values()];
  }, [cases]);
  const drawn = useRef(new Map<string, number>());
  const measure = (key: string, width: number) => {
    drawn.current.set(key, width);
    if (drawn.current.size < texts.length) return;
    const w = (text: string, style: RowStyle) => drawn.current.get(`${style}|${text}`) ?? Number.POSITIVE_INFINITY;
    onDone(widths.flatMap((width_) => cases.flatMap((c) => rowCuts(c, rowFit(c, width_, scale, w), width_, 0.5).map((cut) => `${c.row} ${Math.round(width_)} pt: ${cut}`))));
  };
  return (
    <View style={styles.measured} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {texts.map(({ style, text }) => (
        <Text
          key={`${style}|${text}`}
          style={[STYLES[style], styles.alone]}
          maxFontSizeMultiplier={1.4}
          onTextLayout={(e) => measure(`${style}|${text}`, e.nativeEvent.lines.reduce((sum, l) => sum + l.width, 0))}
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
  const [cuts, setCuts] = useState<string[] | null>(null);
  const done = useCallback((found: string[]) => {
    // eslint-disable-next-line no-console
    console.log(`[e2e] activity-rows ${found.length === 0 ? 'fits' : found.join(' | ')}`);
    setCuts(found);
  }, []);
  const widths = useMemo(() => [...new Set([width, NARROW])], [width]);
  const page = pages[at];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg }]} testID="activity-rows-board">
      <View style={styles.head}>
        <Text style={[typeV2.meta, { color: palette.secondary }]} allowFontScaling={false} testID="activity-rows-page">
          {`rows ${at + 1} of ${pages.length} · ${Math.round(page.width)} pt`}
        </Text>
        <Text style={[typeV2.meta, styles.fit, { color: cuts?.length ? palette.red : palette.secondary }]} allowFontScaling={false} testID="activity-rows-fit">
          {cuts === null ? 'measuring' : cuts.length === 0 ? 'fits' : `cut ${cuts.length}: ${cuts[0]}`}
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
              <SectionRow key={i} title={c.name} figure={c.figure} unit={c.unit} red={c.red} onPress={() => undefined} testID={`board-row-${i}`} />
            ),
          )}
        </View>
      </ScrollView>
      <Measured cases={cases} widths={widths} onDone={done} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 60, paddingHorizontal: 16, paddingBottom: 8 },
  fit: { flex: 1, textAlign: 'center', marginHorizontal: 8 },
  next: { paddingVertical: 8, paddingHorizontal: 16 },
  list: { paddingBottom: 40 },
  measured: { position: 'absolute', top: 0, start: 4000, width: 4000, opacity: 0 },
  alone: { alignSelf: 'flex-start' },
});
