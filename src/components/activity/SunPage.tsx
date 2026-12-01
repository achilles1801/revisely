// Coverage's own page (ACT-47, ACT-48; Revisely Dev's one Activity tab; Majd, Nov 30 2026: "The sun: Chosen", boards
// ~/Documents/revisely-today-mocks/gaps-nov30-4): the sun, one line that says how it stands, and one action. Gaps' page is in it:
// what hasn't come round is a slice out of the sun. A finger changes the words in place; the list button (the screen's) has every
// surah and its date.

import React, { useCallback, useMemo, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { t } from '../../i18n';
import { useSunMove } from '../../lib/release/sunMove';
import { sunSurah, type SunPage as Page, type SunSurah, type sunSays } from '../../lib/sunView';
import { roundsWords, sunLabel, surahValue, surahWords } from '../../lib/sunWords';
import { QuranSun, type SunStep, type SunTarget } from './QuranSun';
import { SunMoving } from './SunMoving';
import { SunSays, useSunFacts, useSunRoom, type SunPageProps } from './sunPageParts';

/** How one moves round it: Revisely Dev's Testing says (ACT-55), until Majd picks. */
export function SunPage(props: SunPageProps) {
  const way = useSunMove();
  return way === 'before' ? <SunBefore {...props} /> : <SunMoving key={way} way={way} {...props} />;
}

/** A finger on a ray: gone when it lifts (ACT-48). */
function SunBefore(props: SunPageProps) {
  const { sun } = props;
  const { pages, days, says, words, n, rounds, rows, byPage, today } = useSunFacts(props);
  const steps = useMemo(
    () =>
      voiceSteps(
        says,
        rows.map((r) => sunSurah(r.number, rows, byPage)!),
        byPage,
        rows,
      ),
    [says, rows, byPage],
  );

  const room = useSunRoom(words.action != null);
  // The surah (or the middle) the finger rests on.
  const [at, setAt] = useState<SunTarget>(null);
  const onRest = useCallback((next: SunTarget) => setAt(next), []);
  const touched =
    at == null ? null : at === 'middle' ? (n == null ? null : roundsWords(n, sun.since)) : surahWords(at, sunSurah(at, rows, byPage), today);

  return (
    <View style={styles.page} testID="insights-coverage">
      <View style={{ marginTop: room.box >= 400 ? 4 : -6 }}>
        <QuranSun
          pages={pages}
          days={days}
          size={room.box}
          fontScale={room.fontScale}
          mirrored={I18nManager.isRTL}
          rounds={rounds}
          label={sunLabel(n)}
          hint={t('sun.hint')}
          steps={steps}
          onRest={onRest}
        />
      </View>
      <SunSays words={words} touched={touched} room={room} style={{ marginTop: room.small ? -8 : 0 }} {...props} />
    </View>
  );
}

/** VoiceOver's surahs: the late ones, longest first, then the rest in the mushaf's order. */
function voiceSteps(
  says: ReturnType<typeof sunSays>,
  surahs: readonly SunSurah[],
  byPage: ReadonlyMap<number, Page>,
  rows: readonly { number: number; pages: { page: number }[] }[],
): SunStep[] {
  const anyLate = new Set(rows.filter((r) => r.pages.some((p) => byPage.get(p.page)?.late)).map((r) => r.number));
  const named = says.kind === 'late' ? says.surahs.map((s) => s.surah) : [];
  const late = [...named, ...[...anyLate].filter((s) => !named.includes(s)).sort((a, b) => a - b)];
  const of = new Map(surahs.map((s) => [s.surah, s]));
  const rest = [...of.keys()].filter((s) => !anyLate.has(s)).sort((a, b) => a - b);
  return [...late, ...rest].map((s) => ({ surah: s, value: surahValue(of.get(s)!, anyLate.has(s)) }));
}

const styles = StyleSheet.create({
  page: { alignItems: 'center' },
});
