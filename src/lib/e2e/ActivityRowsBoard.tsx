// Throwaway: boards 1, 4, 11 and 17 (Nov 29 2026) as a phone draws them.
import React, { useEffect, useState } from 'react';
import { Dimensions, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets, SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { Tap } from '../../components/v2/Tap';
import { arabicFullV2, layoutV2, typeV2 } from '../../theme/v2';
import { spacing } from '../../theme/spacing';
import { getReadPalette } from '../../theme/readPalette';
import { ReciteBar } from '../../components/reciteLive/ReciteBar';
import { ReciteBar as TodayBar } from './TodayReciteBar';
import { ReciteBar as Bar1126 } from './Bar1126';
import { formatAccuracy, mistakesLabel } from '../../lib/reciteLive/score';
import { BarNotePopup } from '../../components/reciteLive/BarNotePopup';
import { ReciteMic } from '../../components/reciteLive/ReciteMic';
import { AccuracyChart } from '../../components/reciteMemory/AccuracyChart';
import { CAPSULE_HEIGHT, PlayerCapsule, type PlayerControls } from '../../components/reader/PlayerCapsule';
import { t } from '../../i18n';
import { MarkCard } from '../../components/reciteLive/MarkCard';
import { WordHistoryCard } from '../../components/reciteMemory/WordHistoryCard';
import { useQuranWordsWhen } from '../../components/reciteMemory/TakeRows';
import type { Mark } from '../reciteLive/contract';
import type { TakeRecord } from '../reciteMemory/record';
import { TIMED_VOICE } from '../reciteLive/wordTimes';
import { resolveVoice } from '../recitation';
import { BOARD_PAGES, EditMemorizedSheet, type MemorizedEntry } from '../../components/activity/EditMemorizedSheet';
import { ayahsOfPages } from '../ayahKeys';
import { dayTitle } from '../activityFormat';

const noop = () => undefined;
const W1 = { w: 1, text: 'يَسْجُدُونَ', tone: 'said' as const };
const W2 = { w: 2, text: 'لِلشَّمْسِ', tone: 'current' as const };
const LONG = { w: 3, text: 'وَٱلْمُسْتَضْعَفِينَ', tone: 'current' as const };
const WRONG = { w: 4, text: 'وَعَزَّرْتُمُوهُمْ', tone: 'wrong' as const };
const DAY = 86_400_000;

type Which = 'develop' | '1126' | 'both';
function Bars({ dir, which, width }: { dir: 'shown' | 'hidden'; which: Which; width?: number }) {
  const ReciteBar_ = which === 'develop' ? (TodayBar as unknown as typeof ReciteBar) : which === '1126' ? (Bar1126 as unknown as typeof ReciteBar) : ReciteBar;
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const surface = { background: read.control, border: read.divider };
  const note = { text: t('reciteLive.bar.amberNote'), colour: palette.markSlipFirm, onPress: noop };
  const base = { onToggleHidden: noop, onNextWord: noop, onWholeAyah: noop, recording: true, status: t('reciteLive.layer.listening'), onPause: noop, onResume: noop, onStop: noop, onClose: noop, surface };
  const score = { text: formatAccuracy(0.985), level: 'warn' as const };
  const hidden = dir === 'hidden';
  const rows: [string, React.ReactNode][] = [
    ['no score yet', <ReciteBar_ key="0" {...base} hidden={hidden} score={null} seconds={9} words={[W1, W2]} phase="live" />],
    ['two words', <ReciteBar_ key="a" {...base} hidden={hidden} score={score} seconds={20} words={[W1, W2]} phase="live" />],
    ['widest word', <ReciteBar_ key="b" {...base} hidden={hidden} score={score} seconds={605} words={[W1, LONG]} phase="live" />],
    ['wrong word, 102 min', <ReciteBar_ key="c" {...base} hidden={hidden} score={{ text: formatAccuracy(1), level: 'good' }} seconds={6135} words={[W1, WRONG]} phase="live" />],
    ['amber line', <ReciteBar_ key="d" {...base} hidden={hidden} score={score} seconds={14} words={[W1]} phase="live" note={note} />],
    ['paused', <ReciteBar_ key="e" {...base} hidden={hidden} score={score} seconds={14} words={[W1]} phase="live" paused />],
    ['undo', <ReciteBar_ key="f" {...base} hidden={hidden} score={score} seconds={14} words={[W1]} phase="live" undo={{ text: t('reciteLive.layer.marked'), onUndo: noop }} />],
    ['slow', <ReciteBar_ key="s" {...base} hidden={hidden} score={score} seconds={14} words={[W1]} phase="live" slow />],
    ['done', <ReciteBar_ key="g" {...base} hidden={hidden} score={score} seconds={44} words={[W1]} phase="done" result={{ text: `${formatAccuracy(0.985)} · ${mistakesLabel(2)}`, short: mistakesLabel(2), onPress: noop } as never} />],
  ];
  return (
    <View style={{ paddingHorizontal: spacing.sm, gap: PHONE < 390 ? 0 : 3, width }}>
      {rows.map(([name, bar]) => (
        <View key={name}>
          <Text allowFontScaling={false} style={[styles.name, { color: palette.secondary }]}>{`${which} ${width ?? ''} ${dir}${width === PHONE ? '' : ` (drawn on a ${PHONE})`}: ${name}`}</Text>
          {bar}
        </View>
      ))}
    </View>
  );
}

/** The bars as words come: a word every STEP ms, the score and the clock changing under them. */
const SAID = ['وَجَدتُّهَا', 'وَقَوْمَهَا', 'يَسْجُدُونَ', 'لِلشَّمْسِ', 'مِن', 'دُونِ', 'ٱللَّهِ', 'وَزَيَّنَ', 'لَهُمُ', 'ٱلشَّيْطَٰنُ', 'أَعْمَٰلَهُمْ', 'فَصَدَّهُمْ', 'عَنِ', 'ٱلسَّبِيلِ', 'فَهُمْ', 'لَا', 'يَهْتَدُونَ', 'وَٱلْمُسْتَضْعَفِينَ', 'وَعَزَّرْتُمُوهُمْ', 'فِى'];
const STEP = 700;
function Moving() {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const [at, setAt] = useState(-1);
  const playing = at >= 0 && at < SAID.length - 1;
  useEffect(() => {
    if (!playing) return undefined;
    const id = setTimeout(() => setAt(at + 1), STEP);
    return () => clearTimeout(id);
  }, [at, playing]);
  const words = at < 0 ? [] : SAID.slice(Math.max(0, at - 1), at + 1).map((text, i, two) => ({ w: at - (two.length - 1 - i), text, tone: (i === two.length - 1 ? 'current' : 'said') as 'current' | 'said' }));
  const base = { onToggleHidden: noop, onNextWord: noop, onWholeAyah: noop, recording: true, status: t('reciteLive.layer.listening'), onPause: noop, onResume: noop, onStop: noop, onClose: noop, surface: { background: read.control, border: read.divider }, words, phase: 'live' as const, seconds: 590 + Math.max(0, at) };
  const score = at < 6 ? { text: '100%', level: 'good' as const } : at < 13 ? { text: '98.5%', level: 'warn' as const } : { text: '100%', level: 'good' as const };
  const rows: [string, number | undefined, boolean, boolean][] = [
    ['hidden, a score', undefined, true, true],
    ['hidden, no score', undefined, true, false],
    ['shown, a score', undefined, false, true],
    ['shown, no score', undefined, false, false],
    ['375 hidden, a score', 375, true, true],
    ['360 hidden, a score', 360, true, true],
  ];
  return (
    <View>
      <Tap onPress={() => setAt(0)} accessibilityRole="button" testID="moving-play" style={styles.next}>
        <Text style={[typeV2.meta, { color: palette.text }]} allowFontScaling={false}>Play</Text>
      </Tap>
      <Text allowFontScaling={false} style={[styles.name, { color: palette.secondary }]} testID="moving-at">{`word ${at + 1} of ${SAID.length}`}</Text>
      {rows.map(([name, width, hidden, scored]) => (
        <View key={name} style={{ paddingHorizontal: spacing.sm, width, marginBottom: 6 }}>
          <Text allowFontScaling={false} style={[styles.name, { color: palette.secondary }]}>{name}</Text>
          <ReciteBar {...base} hidden={hidden} score={scored ? score : null} />
        </View>
      ))}
    </View>
  );
}

function Popup() {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const insets = useSafeAreaInsets();
  const note = { text: t('reciteLive.bar.amberNote'), colour: palette.markSlipFirm };
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View style={{ flex: 1, paddingTop: 100, alignItems: 'center' }}>
        {Array.from({ length: 12 }, (_, i) => (
          <Text key={i} style={[arabicFullV2(20), { color: palette.text }]} allowFontScaling={false}>
            وَجَدتُّهَا وَقَوْمَهَا يَسْجُدُونَ لِلشَّمْسِ مِن دُونِ ٱللَّهِ
          </Text>
        ))}
      </View>
      <View style={{ position: 'absolute', left: spacing.sm, right: spacing.sm, bottom: insets.bottom + spacing.sm }}>
        <ReciteBar hidden={false} onToggleHidden={noop} onNextWord={noop} onWholeAyah={noop} recording status="" onPause={noop} onResume={noop} onStop={noop} onClose={noop} surface={{ background: read.control, border: read.divider }} score={{ text: '98.5%', level: 'warn' }} seconds={14} words={[W1]} phase="live" note={{ ...note, onPress: noop, open: true }} />
      </View>
      <BarNotePopup note={note} open bottom={insets.bottom + spacing.sm + CAPSULE_HEIGHT + spacing.sm} onClose={noop} />
    </View>
  );
}

function Charts({ which }: { which: 'few' | 'many' }) {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const now = new Date(2026, 10, 29, 10, 8).getTime();
  const past = new Date(2025, 10, 12, 9, 0).getTime();
  const wave = (i: number) => 0.93 + 0.06 * Math.abs(Math.sin(i * 1.3));
  const cases: [string, { at: number; accuracy: number }[]][] =
    which === 'few'
      ? [
          ['1 take', [{ at: now - 60_000, accuracy: 0.985 }]],
          ['2 takes, 4 minutes apart', [{ at: now - 300_000, accuracy: 0.985 }, { at: now - 60_000, accuracy: 0.985 }]],
          ['2 takes of one day a year ago', [{ at: past, accuracy: 0.91 }, { at: past + 5 * 3_600_000, accuracy: 0.97 }]],
        ]
      : [
          ['6 takes over 13 days', [13, 11, 7, 6, 2, 0].map((d, i) => ({ at: now - d * DAY - 60_000, accuracy: wave(i) }))],
          ['40 takes of today', Array.from({ length: 40 }, (_, i) => ({ at: now - (40 - i) * 60_000, accuracy: wave(i) }))],
          ['120 takes over 2 years', Array.from({ length: 120 }, (_, i) => ({ at: now - (119 - i) * 6 * DAY, accuracy: wave(i) }))],
        ];
  return (
    <View style={{ paddingHorizontal: layoutV2.gutter, backgroundColor: palette.sheet, paddingBottom: 8 }}>
      {cases.map(([name, points]) => (
        <View key={name}>
          <Text allowFontScaling={false} style={[styles.name, { color: palette.secondary }]}>{name}</Text>
          <AccuracyChart points={points} width={width - layoutV2.gutter * 2} now={now} />
        </View>
      ))}
    </View>
  );
}

function Player() {
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const base: PlayerControls = { state: { status: 'idle', verse: null } as PlayerControls['state'], voiceName: 'Al-Husary (Murattal)', speed: 1, onPlayPage: noop, onPause: noop, onResume: noop, onStop: noop, onPrevious: noop, onNext: noop, onPickReciter: noop, onSpeed: noop, onOptions: noop };
  const verse = { sura: 27, ayah: 23 };
  const states: [string, PlayerControls['state']][] = [
    ['idle', { status: 'idle', verse: null }],
    ['playing', { status: 'playing', verse }],
    ['paused', { status: 'paused', verse }],
    ['loading', { status: 'loading', verse }],
    ['error', { status: 'error', verse }],
  ] as [string, PlayerControls['state']][];
  return (
    <View style={{ paddingHorizontal: spacing.sm, gap: 8 }}>
      {states.map(([name, state]) => (
        <View key={name}>
          <Text allowFontScaling={false} style={[styles.name, { color: palette.secondary }]}>{name}</Text>
          <PlayerCapsule player={{ ...base, state }} page={379} surface={{ background: read.control, border: read.divider }} record={<ReciteMic mode="recite" onPress={noop} onLongPress={noop} />} />
        </View>
      ))}
    </View>
  );
}

const HEARD: Mark = { id: '48742:e2e:word', w: 48742, ayah: [27, 25], kind: 'word', detail: 'lookalike', sure: 'clear', heard: 'وَٱلْمُسْتَضْعَفِينَ', heardExact: true, t: [4, 5] };
const CARD_NOW = new Date(2026, 10, 29, 10, 8).getTime();
const takeRow = (i: number): TakeRecord => ({ id: `t${i}`, kind: 'take', take: null, createdAt: CARD_NOW - i * 26 * 3_600_000, rev: 1, day: '2026-11-29', level: 'words', hidden: i % 2 === 1, from: 48700, to: 48800, secs: 60, mistakes: 2, tajweed: 0, unclear: 0, accuracy: 0.97, marks: i % 2 ? [] : [HEARD], passed: [], recordingId: `r${i}` } as unknown as TakeRecord);
/** Hear it's two cards (RECITE-36), in another voice than the account's: every button beside it. */
function HearCard({ which }: { which: 'mark' | 'past' }) {
  const words = useQuranWordsWhen(true);
  const voice = resolveVoice(TIMED_VOICE).reciter.short;
  if (!words) return null;
  const anchor = { x: 40, y: 60, width: 60, height: 4 };
  return (
    <View style={{ flex: 1 }} collapsable={false}>
      {which === 'mark' ? (
        <MarkCard marks={[HEARD]} words={words} anchor={anchor} onDismiss={noop} onHear={noop} hearVoice={voice} onYours={noop} onSimilar={noop} hasSimilar onClose={noop} />
      ) : (
        <WordHistoryCard
          memory={{ w: HEARD.w, group: 'word', attempts: [1].map((i) => ({ take: takeRow(i), right: i % 2 === 1, mark: i % 2 ? null : HEARD, t: 4 })), open: true, rightDays: 1, needed: 1, lastMark: HEARD, clearedByHand: false }}
          words={words} anchor={anchor} now={CARD_NOW} today="2026-11-29" canPlay={() => true} onPlay={noop} onClear={noop} onHear={noop} hearVoice={voice} onSimilar={noop} hasSimilar onSeeAll={noop} onClose={noop}
        />
      )}
    </View>
  );
}

/** A day's Memorized entry being edited (MEM-15): two parts, its minutes; a bar of buttons for the entry it opens on. */
const ENTRIES: [string, MemorizedEntry][] = [
  ['one', { id: 'a', day: '2026-11-02', pages: [562, 563], verses: ayahsOfPages([562, 563]).slice(0, 20), minutes: 25 }],
  ['two', { id: 'b', day: '2026-11-02', pages: [562, 604], verses: [...ayahsOfPages([562]), 112001, 112002, 112003, 112004], minutes: 1440 }],
  ['many', { id: 'c', day: '2026-11-02', pages: Array.from({ length: 48 }, (_, i) => 2 + i) }],
];
BOARD_PAGES.current = []; // no account here: never useApp
function EditSheet() {
  const [entry, setEntry] = useState<MemorizedEntry | null>(null);
  return (
    <View style={{ flex: 1, padding: 16, gap: 24 }}>
      {ENTRIES.map(([name, e]) => (
        <Tap key={name} onPress={() => { BOARD_PAGES.current = Array.from({ length: 604 }, (_, i) => ({ pageNumber: i + 1, status: e.pages.includes(i + 1) || (i >= 300 && i < 320) ? 'memorized' : 'not_memorized', dateMemorized: null }) as never); setEntry({ ...e }); }} accessibilityRole="button" testID={`edit-entry-${name}`}>
          <Text allowFontScaling={false}>{name}</Text>
        </Tap>
      ))}
      <EditMemorizedSheet entry={entry} dayName={`${dayTitle('2026-11-02', '2026-11-03').title} · ${dayTitle('2026-11-02', '2026-11-03').subtitle}`} onClose={() => setEntry(null)} onSave={async () => setEntry(null)} onEmptied={noop} />
    </View>
  );
}

/** A Pro Max draws the three widths; a smaller phone, its own alone. */
const PHONE = Math.round(Dimensions.get('window').width);
const OWN: readonly number[] = PHONE >= 430 ? [375, 390, 440] : [PHONE];
const PAGES: [string, React.ReactNode][] = OWN.flatMap((w) =>
  (['hidden', 'shown'] as const).flatMap((dir) =>
    (['develop', '1126', 'both'] as const).map((which): [string, React.ReactNode] => [`${w} ${dir} ${which}`, <Bars key={`${w}${dir}${which}`} dir={dir} which={which} width={w} />]),
  ),
).concat([['past card', <HearCard key="past" which="past" />], ['edit', <EditSheet key="edit" />]]);

export function ActivityRowsBoard() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={StyleSheet.absoluteFill}>
      <Board />
    </SafeAreaProvider>
  );
}

function Board() {
  const { palette } = useTheme();
  const [at, setAt] = useState(0);
  useQuranWordsWhen(true); // loaded before the cards' pages
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg }]} testID="activity-rows-board">
      {PAGES[at][0] === 'popup' ? PAGES[at][1] : null}
      <View style={[styles.head, PHONE < 390 && { paddingTop: 22 }]}>
        <Text style={[typeV2.meta, { color: palette.secondary }]} allowFontScaling={false} testID="activity-rows-page">
          {`rows ${at + 1} of ${PAGES.length}`}
        </Text>
        {at < PAGES.length - 1 ? (
          <Tap onPress={() => setAt(at + 1)} accessibilityRole="button" testID="activity-rows-next" style={styles.next}>
            <Text style={[typeV2.meta, { color: palette.text }]} allowFontScaling={false}>
              Next
            </Text>
          </Tap>
        ) : null}
      </View>
      {PAGES[at][0] === 'popup' ? null : PAGES[at][1]}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 44, paddingHorizontal: 16, paddingBottom: 2 },
  next: { paddingVertical: 6, paddingHorizontal: 16 },
  name: { fontSize: 10, lineHeight: 13 },
});
