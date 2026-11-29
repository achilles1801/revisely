// Throwaway: boards 1, 4, 11 and 17 (Nov 29 2026) as a phone draws them.
import React, { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets, SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { Tap } from '../../components/v2/Tap';
import { arabicFullV2, layoutV2, typeV2 } from '../../theme/v2';
import { spacing } from '../../theme/spacing';
import { getReadPalette } from '../../theme/readPalette';
import { ReciteBar, BAR_WORDS, BAR_WORDS_MAX_SCALE } from '../../components/reciteLive/ReciteBar';
import { ReciteBar as TodayBar } from './TodayReciteBar';
import { BarNotePopup } from '../../components/reciteLive/BarNotePopup';
import { ReciteMic } from '../../components/reciteLive/ReciteMic';
import { AccuracyChart } from '../../components/reciteMemory/AccuracyChart';
import { CAPSULE_HEIGHT, PlayerCapsule, type PlayerControls } from '../../components/reader/PlayerCapsule';
import { t } from '../../i18n';

const noop = () => undefined;
const W1 = { w: 1, text: 'يَسْجُدُونَ', tone: 'said' as const };
const W2 = { w: 2, text: 'لِلشَّمْسِ', tone: 'current' as const };
const LONG = { w: 3, text: 'وَٱلْمُسْتَضْعَفِينَ', tone: 'current' as const };
const WRONG = { w: 4, text: 'وَعَزَّرْتُمُوهُمْ', tone: 'wrong' as const };
const DAY = 86_400_000;

function Bars({ dir, today, width }: { dir: 'shown' | 'hidden'; today?: boolean; width?: number }) {
  const ReciteBar_ = today ? (TodayBar as unknown as typeof ReciteBar) : ReciteBar;
  const { palette, isDark } = useTheme();
  const read = getReadPalette(isDark);
  const surface = { background: read.control, border: read.divider };
  const note = { text: t('reciteLive.bar.amberNote'), colour: palette.markSlipFirm, onPress: noop };
  const base = { onToggleHidden: noop, onNextWord: noop, onWholeAyah: noop, recording: true, status: t('reciteLive.layer.listening'), onPause: noop, onResume: noop, onStop: noop, onClose: noop, surface };
  const score = { text: '98.5%', level: 'warn' as const };
  const hidden = dir === 'hidden';
  const rows: [string, React.ReactNode][] = [
    ['no score yet', <ReciteBar_ key="0" {...base} hidden={hidden} score={null} seconds={9} words={[W1, W2]} phase="live" />],
    ['two words', <ReciteBar_ key="a" {...base} hidden={hidden} score={score} seconds={20} words={[W1, W2]} phase="live" />],
    ['widest word', <ReciteBar_ key="b" {...base} hidden={hidden} score={score} seconds={605} words={[W1, LONG]} phase="live" />],
    ['wrong word, 102 min', <ReciteBar_ key="c" {...base} hidden={hidden} score={{ text: '100%', level: 'good' }} seconds={6135} words={[W1, WRONG]} phase="live" />],
    ['amber line', <ReciteBar_ key="d" {...base} hidden={hidden} score={score} seconds={14} words={[W1]} phase="live" note={note} />],
    ['paused', <ReciteBar_ key="e" {...base} hidden={hidden} score={score} seconds={14} words={[W1]} phase="live" paused />],
    ['undo', <ReciteBar_ key="f" {...base} hidden={hidden} score={score} seconds={14} words={[W1]} phase="live" undo={{ text: t('reciteLive.layer.marked'), onUndo: noop }} />],
    ['done', <ReciteBar_ key="g" {...base} hidden={hidden} score={score} seconds={44} words={[W1]} phase="done" result={{ text: '98.5% · 2 mistakes', onPress: noop }} />],
  ];
  return (
    <View style={{ paddingHorizontal: spacing.sm, gap: 3, width }}>
      {rows.map(([name, bar]) => (
        <View key={name}>
          <Text allowFontScaling={false} style={[styles.name, { color: palette.secondary }]}>{`${today ? 'TODAY ' : ''}${width ?? ''} ${dir}: ${name}`}</Text>
          {bar}
        </View>
      ))}
    </View>
  );
}

/** The words' text alone, in the room a bar leaves it, drawn other ways. */
function Ways() {
  const { palette } = useTheme();
  const pairs = [[W1, W2], [W1, LONG], [W1, WRONG]];
  const ways: [string, object, object][] = [
    ['as it is', {}, {}],
    ['textAlign right, full width', {}, { textAlign: 'right', width: '100%' }],
    ['textAlign left', {}, { textAlign: 'left' }],
    ['head', { ellipsizeMode: 'head' }, {}],
    ['clip', { ellipsizeMode: 'clip' }, {}],
    ['fit both 0.7', { adjustsFontSizeToFit: true, minimumFontScale: 0.7 }, {}],
    ['newest, fit', { adjustsFontSizeToFit: true, minimumFontScale: 0.6, only: true }, {}],
    ['flat string', { flat: true }, {}],
  ];
  return (
    <View style={{ paddingHorizontal: 8 }}>
      {ways.map(([name, props, style]) => {
        const { only, flat, ...rest } = props as { only?: boolean; flat?: boolean };
        return (
          <View key={name}>
            <Text allowFontScaling={false} style={[styles.name, { color: palette.secondary }]}>{name}</Text>
            {[51, 100].map((room) => (
              <View key={room} style={{ flexDirection: 'row', gap: 14 }}>
                {pairs.map((pair, k) => {
                  const ws = only ? pair.slice(-1) : pair;
                  return (
                    <View key={k} style={{ width: room, height: 40, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', borderColor: palette.red, borderWidth: 0.5 }}>
                      <Text style={[BAR_WORDS, { writingDirection: 'rtl', flexShrink: 1, color: palette.text }, style]} numberOfLines={1} maxFontSizeMultiplier={BAR_WORDS_MAX_SCALE} {...rest}>
                        {flat ? ws.map((w) => w.text).join(' ') : ws.map((w, i) => (
                          <Text key={w.w} style={{ color: w.tone === 'current' ? palette.followInk : palette.text }}>
                            {i > 0 ? ' ' : ''}
                            {w.text}
                          </Text>
                        ))}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        );
      })}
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

const PAGES: [string, React.ReactNode][] = [
  ['360 today', <Bars key="t360" dir="hidden" width={360} today />],
  ['360 hidden', <Bars key="h360" dir="hidden" width={360} />],
  ['375 hidden', <Bars key="h375" dir="hidden" width={375} />],
  ['today hidden', <Bars key="th" dir="hidden" today />],
  ['today shown', <Bars key="ts" dir="shown" today />],
  ['ways', <Ways key="w" />],
  ['bars hidden', <Bars key="h" dir="hidden" />],
  ['bars shown', <Bars key="s" dir="shown" />],
  ['popup', <Popup key="p" />],
  ['charts few', <Charts key="f" which="few" />],
  ['charts many', <Charts key="m" which="many" />],
  ['player', <Player key="c" />],
];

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
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg }]} testID="activity-rows-board">
      {PAGES[at][0] === 'popup' ? PAGES[at][1] : null}
      <View style={styles.head}>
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
