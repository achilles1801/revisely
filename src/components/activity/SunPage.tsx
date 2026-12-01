// Coverage's own page (ACT-47; Revisely Dev's one Activity tab; Majd, Nov 30 2026: "The sun: Chosen", boards
// ~/Documents/revisely-today-mocks/gaps-nov30-4): the sun, one line that says how it stands, and one action. Gaps' page is in it: what
// hasn't come round is a slice out of the sun. Under the sun, Juz | Surah | Page (ACT-54); a thumb turns it (ACT-56; Majd, Dec 1:
// "turning is def better than arrows"). The sentence never changes with the cut; what is lit has its own words over it, and stays lit
// until it, the middle, the words or the empty ground is tapped. The list button (the screen's) has every one and its date.

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { I18nManager, Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useReduceMotion } from '../../design/motion';
import { t } from '../../i18n';
import { cutLayout, namedFirst, pageCutOffered, unitAt } from '../../lib/sunCut';
import { cutsFor, useSunCut } from '../../lib/sunCutPref';
import { sunDrawing } from '../../lib/sunDrawing';
import { lastRevisedRows } from '../../lib/lastRevised';
import { stepped } from '../../lib/sunMove';
import { sunRadii, type SunFrame } from '../../lib/sunView';
import { roundsWords, sunLabel, unitValue, unitWords } from '../../lib/sunWords';
import { layoutV2 } from '../../theme/v2';
import { QuranSun } from './QuranSun';
import { useOpening } from './sunParts';
import { ROW_HEIGHT, SunCutRow } from './SunCutRow';
import { SunSays, useSunFacts, useSunRoom, type SunPageProps } from './sunPageParts';
import { useSunMover, type SunTold } from './useSunMover';

const HINTS = { juz: 'sun.moveHintJuz', surah: 'sun.moveHintSurah', page: 'sun.moveHintPage' } as const;

/** The words' distance from the row. */
const WORDS_TOP = 14;

export function SunPage(props: SunPageProps) {
  const { sun } = props;
  const { input } = sun;
  const { pages, days, says, words, n, rounds, rows: surahs, byPage, today } = useSunFacts(props);
  const few = pageCutOffered(pages.length);
  const [cut, setCut] = useSunCut(sun.uid, few);
  const still = useReduceMotion();
  const room = useSunRoom(words.action != null);
  const mirrored = I18nManager.isRTL;
  const frame: SunFrame = useMemo(() => ({ size: room.box, ...sunRadii(room.box), mirrored }), [room.box, mirrored]);
  const drawing = useMemo(() => sunDrawing(pages, days, frame, cut), [pages, days, frame, cut]);
  // Its place in the circle doesn't change with the box.
  const layout = useMemo(() => cutLayout(pages, cut), [pages, cut]);
  const rows = useMemo(() => new Map(lastRevisedRows(cut, input).map((r) => [r.number, r])), [cut, input]);
  const start = useMemo(() => {
    const unit = namedFirst(says, pages, cut, new Map(surahs.map((r) => [r.number, r])));
    return Math.max(
      0,
      layout.units.findIndex((u) => u.unit === unit),
    );
  }, [says, pages, cut, surahs, layout]);
  const memorized = useMemo(() => pages.map((p) => p.page), [pages]);
  const shown = useCallback((told: SunTold) => (told == null || told === 'middle' ? null : unitAt(told, layout, memorized)), [layout, memorized]);

  const { opening, t: clock, end } = useOpening(!still && pages.length > 0);
  const mover = useSunMover({
    layout,
    frame,
    start,
    shown,
    hasMiddle: rounds != null,
    still,
    onMove: () => opening && end(),
    testID: 'quran-sun',
  });
  const { told, rest, go, kept } = mover;
  // Another cut while it opens: the cover is the first one's.
  const first = useRef(cut);
  useEffect(() => {
    if (first.current !== cut) end();
  }, [cut, end]);

  const unit = shown(told);
  const touched =
    told === 'middle'
      ? n == null
        ? null
        : roundsWords(n, sun.since)
      : unit == null
        ? null
        : unitWords(cut, unit, rows.get(unit) ?? null, byPage, today);

  // ── VoiceOver: one adjustable, a unit at a time, in the mushaf's order ──
  const here = layout.units.findIndex((u) => u.unit === unit);
  const of = layout.units.length;
  const spoken = here >= 0 ? here : start;
  const row = of > 0 ? rows.get(layout.units[spoken].unit) : undefined;
  const isLate = (i: number) => layout.units[i].cells.some((c) => byPage.get(c.page)?.late);
  const value = row ? unitValue(row, isLate(spoken), { n: spoken + 1, of }) : undefined;
  const nextLate = Array.from({ length: of }, (_, k) => stepped(spoken, k + 1, of)).find(isLate);
  const onAction = (e: AccessibilityActionEvent) => {
    const { actionName } = e.nativeEvent;
    if (of === 0) return;
    if (actionName === 'increment') go(here >= 0 ? stepped(here, 1, of) : start);
    if (actionName === 'decrement') go(here >= 0 ? stepped(here, -1, of) : start);
    if (actionName === 'nextLate' && nextLate != null) go(nextLate);
  };
  const actions = [{ name: 'increment' }, { name: 'decrement' }, ...(nextLate != null ? [{ name: 'nextLate', label: t('sun.nextLate') }] : [])];

  // ── A drag begins anywhere but on the pills and the button ──
  const controls = useRef({ row: 0, words: 0, action: null as { from: number; to: number } | null });
  const said = touched != null;
  const keep = useCallback(() => {
    const { row: y, words: top, action } = controls.current;
    // Under what is lit the button is gone.
    const button = action && !said ? [{ from: top + WORDS_TOP + action.from, to: top + WORDS_TOP + action.to }] : [];
    kept.value = [{ from: y, to: y + ROW_HEIGHT }, ...button];
  }, [kept, said]);
  useEffect(keep, [keep]);
  const page = (
    <Pressable
      onPress={rest}
      disabled={touched == null}
      accessible={false}
      // Down to the tab bar, under Revo's button, so the empty ground is the page's too (and a drag can begin there).
      style={[styles.page, { minHeight: room.height - layoutV2.rowPad, marginBottom: -room.revo }]}
      testID="insights-coverage"
    >
      <View style={{ marginTop: room.box >= 400 ? 4 : -2 }}>
        <QuranSun
          drawing={drawing}
          pages={pages}
          days={days}
          frame={frame}
          fontScale={room.fontScale}
          rounds={rounds}
          mover={mover}
          mark={!still}
          still={still}
          fades={!still && told == null}
          opening={opening ? clock : null}
          label={sunLabel(n)}
          hint={t(HINTS[cut])}
          value={value}
          actions={actions}
          onAction={onAction}
        />
      </View>
      <View
        style={{ marginTop: room.box >= 400 ? 2 : 4 }}
        testID="sun-row"
        onLayout={(e) => {
          controls.current.row = e.nativeEvent.layout.y;
          keep();
        }}
      >
        <SunCutRow cut={cut} cuts={cutsFor(few)} onCut={setCut} />
      </View>
      <View
        style={styles.words}
        testID="sun-says"
        onLayout={(e) => {
          controls.current.words = e.nativeEvent.layout.y;
          keep();
        }}
      >
        <SunSays
          words={words}
          touched={touched}
          room={room}
          onAction={(e) => {
            const { y, height } = e.nativeEvent.layout;
            controls.current.action = { from: y, to: y + height };
            keep();
          }}
          {...props}
        />
      </View>
    </Pressable>
  );
  return <GestureDetector gesture={mover.onPage}>{page}</GestureDetector>;
}

const styles = StyleSheet.create({
  page: { alignItems: 'center' },
  words: { alignSelf: 'stretch', paddingTop: WORDS_TOP },
});
