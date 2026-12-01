// Throwaway: Coverage's page as the mock has it (gaps-nov30-4), with the mock's own accounts and the cases it doesn't draw.
import React, { useMemo, useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeContext } from '../../context/ThemeContext';
import { paletteV2, v2ThemeColors, type AccentName } from '../../theme/v2';
import { BarTitle, IconButton, TopBar } from '../../components/v2/TopBar';
import { SunPage } from '../../components/activity/SunPage';
import { Tap } from '../../components/v2/Tap';
import { backIcon } from '../../i18n/direction';
import { currentLanguage, t } from '../../i18n';
import { SECTION_LABELS } from '../activitySections';
import { shiftDay } from '../dayKeys';
import type { SunData } from '../sunData';
import type { SunCut } from '../sunCut';
import { useSunCut } from '../sunCutPref';

const CASES = require('./sunCases.json') as Record<string, { cycle: number; firstDay: string; rounds: number; pages: [number, number, number, number | null][] }>;
const TODAY = '2026-11-29';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/** [name, case, dark, accent, cut] */
type Shot = [string, string, boolean, AccentName, SunCut];
const EN: Shot[] = [
  ['l1-juz', 'main', true, 'crimson', 'juz'], ['l2-surah', 'main', true, 'crimson', 'surah'], ['l3-three-juz', 'three', true, 'crimson', 'juz'], ['l4-three-surah', 'three', true, 'crimson', 'surah'],
  ['l5-light', 'main', false, 'crimson', 'juz'], ['l6-light-three', 'three', false, 'crimson', 'surah'], ['l7-indigo-light', 'three', false, 'indigo', 'juz'], ['l8-jade', 'half', true, 'jade', 'juz'], ['l9-jade-light', 'half', false, 'jade', 'surah'],
  ['l10-away', 'away', true, 'crimson', 'juz'], ['l11-new', 'fresh', true, 'crimson', 'juz'], ['l12-plan2-page', 'plan2', true, 'crimson', 'page'], ['l13-plan2-surah', 'plan2', true, 'crimson', 'surah'], ['l14-plan20', 'plan20', true, 'crimson', 'juz'], ['l15-plan60', 'plan60', true, 'crimson', 'juz'],
  ['l16-empty', 'empty', true, 'crimson', 'juz'], ['l17-one', 'one', true, 'crimson', 'page'], ['l18-604', 'all', true, 'crimson', 'juz'], ['l19-604-surah', 'all', true, 'crimson', 'surah'], ['l20-many', 'many', true, 'crimson', 'juz'], ['l21-never', 'never', true, 'crimson', 'juz'], ['l22-outside', 'outside', true, 'crimson', 'juz'], ['l23-wide', 'wide', true, 'crimson', 'juz'], ['l24-mixed', 'mixed', true, 'crimson', 'surah'], ['l25-ontime', 'ontime', true, 'crimson', 'juz'], ['l26-noplan', 'noplan', true, 'crimson', 'juz'],
  ['c1-turn', 'main', true, 'crimson', 'surah'],
];
const AR: Shot[] = [['l1-juz', 'main', true, 'crimson', 'juz'], ['l4-three-surah', 'three', true, 'crimson', 'surah'], ['l6-light-three', 'three', false, 'crimson', 'juz'], ['l12-plan2-page', 'plan2', true, 'crimson', 'page'], ['l11-new', 'fresh', true, 'crimson', 'juz'], ['c1-turn', 'main', true, 'crimson', 'juz']];

function made(name: string): { pages: [number, number, number, number | null][]; cycle: number; rounds: number } {
  const all = (f: (p: number) => [number, number, number | null], ps = range(1, 604)) => ps.map((p) => [p, ...f(p)] as [number, number, number, number | null]);
  switch (name) {
    case 'empty': return { pages: [], cycle: 1, rounds: 0 };
    case 'one': return { pages: [[582, 1, 0, 1]], cycle: 1, rounds: 12 };
    case 'all': return { pages: all((p) => [1, Math.floor((604 - p) / 20), (p - 1) / 20 | 0]), cycle: 31, rounds: 128.4 };
    case 'many': return { pages: all((p) => [1, p % 50 < 8 ? 40 + (p % 7) : 4, p % 25]), cycle: 31, rounds: 9.9 };
    case 'outside': return { pages: all((p) => [1, p < 49 ? 60 : p < 77 ? 45 : 4, p < 49 ? null : p % 20]), cycle: 31, rounds: 1.2 };
    case 'never': return { pages: all((p) => [p >= 562 && p <= 581 ? 0 : 1, p >= 562 && p <= 581 ? 80 : 4, p % 20]), cycle: 31, rounds: 0.99 };
    case 'wide': return { pages: all((p) => [1, p <= 280 ? 50 : 4, p % 20]), cycle: 31, rounds: 2 };
    case 'mixed': return { pages: all((p) => [p % 11 === 0 ? 0 : 1, (p * 7) % 29, p % 20]), cycle: 31, rounds: 3.5 };
    case 'ontime': return { pages: all((p) => [1, p > 20 && p <= 40 ? 0 : 36, p % 20]), cycle: 23, rounds: 2.9 };
    default: throw new Error(name);
  }
}
function dataOf(name: string): { sun: SunData; revised: { countsFor: string; pages: number[] }[] | null } {
  const key = name === 'waiting' || name === 'noplan' ? 'main' : name;
  const c = CASES[key] ?? { ...made(key), firstDay: '2026-08-31' };
  const by = new Map(c.pages.map((p) => [p[0], p]));
  return {
    sun: {
      uid: 'board',
      input: {
        memorized: c.pages.map((p) => p[0]),
        last: (p) => (by.get(p)?.[1] ? shiftDay(TODAY, -by.get(p)![2]) : null),
        since: (p) => (by.get(p) ? shiftDay(TODAY, -(by.get(p)![2] ?? 0)) : null),
        today: TODAY,
        cycleDays: name === 'noplan' ? null : c.cycle,
        comesRound: new Map(c.pages.filter((p) => p[3] != null && name !== 'noplan').map((p) => [p[0], shiftDay(TODAY, p[3]!)])),
      },
      perDay: Math.ceil(c.pages.length / c.cycle),
      since: c.firstDay,
      firstRoundUntil: shiftDay(c.firstDay, c.cycle - 1),
      todayLeft: true,
    },
    revised: name === 'waiting' ? null : [{ countsFor: TODAY, pages: Array.from({ length: Math.round(c.rounds * c.pages.length) }, () => 1) }],
  };
}

export function SunBoard() {
  const shots = currentLanguage() === 'ar' ? AR : EN;
  const [at, setAt] = useState(0);
  const [first, setFirst] = useState<ReadonlySet<number>>(new Set());
  const [name, which, dark, accent, cut] = shots[at];
  const [, setCut] = useSunCut(name, true);
  React.useLayoutEffect(() => setCut(cut), [name, cut, setCut]);
  const { top } = useSafeAreaInsets();
  const data = useMemo(() => { const d = dataOf(which); return { ...d, sun: { ...d.sun, uid: name } }; }, [which, name]);
  const done = name === '53-first-tomorrow' ? new Set(data.sun.input.memorized) : first;
  const palette = paletteV2(dark, accent);
  const value = { themeMode: dark ? 'dark' : 'light', isDark: dark, palette, theme: v2ThemeColors(dark, accent), setThemeMode: () => undefined } as never;
  return (
    <ThemeContext.Provider value={value}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg, paddingTop: top }]} testID="sun-board">
        <TopBar
          center={<BarTitle title={SECTION_LABELS.insights.coverage} fit />}
          left={<IconButton icon={backIcon()} onPress={() => undefined} label="Back" size={26} />}
          right={<IconButton icon="list" onPress={() => undefined} label={t('sun.list')} size={25} />}
        />
        <ScrollView contentContainerStyle={{ paddingBottom: 170 }}>
          <SunPage key={`${at}`} sun={data.sun} revised={data.revised} firstTomorrow={done} onReviseTomorrow={(p) => setFirst(new Set(p))} onStartToday={() => undefined} />
        </ScrollView>
        <View style={styles.foot}>
          <Text allowFontScaling={false} style={{ color: palette.secondary, fontSize: 10 }} testID={`sun-board-at-${at + 1}`}>{name}</Text>
          {at < shots.length - 1 ? (
            <Tap onPress={() => { setFirst(new Set()); setAt(at + 1); }} accessibilityRole="button" testID="sun-board-next" style={styles.next}>
              <Text allowFontScaling={false} style={{ color: palette.secondary, fontSize: 10 }}>Next</Text>
            </Tap>
          ) : null}
        </View>
      </View>
    </ThemeContext.Provider>
  );
}
const styles = StyleSheet.create({
  foot: { position: 'absolute', bottom: 24, start: 16, end: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  next: { paddingHorizontal: 20, paddingVertical: 8 },
});
