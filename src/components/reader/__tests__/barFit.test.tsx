// READ-5: the reader's controls fit its bar, whatever plays, records or times (Majd, Dec 4 2026: "bottom right timer gets
// messed up when u listen to a reciter or even pause it"; on his Pro Max the timer was pushed off the bar's end and read
// "0:0"). Every case the bar can hold, on an SE, a Pro and a Pro Max, at the usual and the largest text, in English and
// Arabic: nothing is wider than the bar, the timer's clock is whole and the mic is there.
//
// Laid out with jest/staticFit (an estimate that errs wide, see its header), and the bar's own onLayout fed with the widths it
// works out, as React Native would.
import React from 'react';
import { View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { PlayerCapsule, PlayerControls, capsuleCompact } from '../PlayerCapsule';
import { BarButton } from '../../reciteLive/ReciteBar';
import { ReciteMic } from '../../reciteLive/ReciteMic';
import { RecordButton } from '../../recordings/RecordButton';
import { TimerChip } from '../../timer/TimerChip';
import { find, tooWide, widthOf, type HostNode } from '../../../../jest/staticFit';
import { i18n } from '../../../i18n';
import type { ActiveReadingTimer } from '../../../lib/readingTimer';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return {
    Ionicons: ({ name, size, color }: { name: string; size?: number; color?: string }) => (
      <Text testID={`icon-${name}`} style={{ width: size ?? 22, color }}>
        {name}
      </Text>
    ),
  };
});
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2, v2ThemeColors } = jest.requireActual('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'indigo'), theme: v2ThemeColors(true, 'indigo'), isDark: true }) };
});
let mockTimer: ActiveReadingTimer | null = null;
jest.mock('../../../context/ReadingTimerContext', () => ({
  useReadingTimer: () => ({ timer: mockTimer }),
  useNow: () => Date.now(),
}));
jest.mock('../../timer/TimerCard', () => ({ TimerCard: () => null }));

/** The phones' widths; the footer keeps 12 pt each side (QuranReaderScreen's and the session's `footer`). */
const PHONES = { SE: 375, Pro: 402, 'Pro Max': 440 } as const;
const FOOTER_PADDING = 12;
/** The usual text, and the largest accessibility size. */
const SIZES = [1, 3.12] as const;
/** The reciter's name keeps at least this (two or three letters and "…" at the largest text). */
const NAME_MIN = 36;

const VERSE = { sura: 17, ayah: 1 };
const player = (state: PlayerControls['state'], speed = 1): PlayerControls => ({
  state,
  voiceName: 'Mishary Rashid Alafasy (Murattal)',
  speed,
  onPlayPage: jest.fn(),
  onPause: jest.fn(),
  onResume: jest.fn(),
  onStop: jest.fn(),
  onPrevious: jest.fn(),
  onNext: jest.fn(),
  onPickReciter: jest.fn(),
  onSpeed: jest.fn(),
  onOptions: jest.fn(),
});

const AUDIO = {
  off: { status: 'idle', verse: null },
  playing: { status: 'playing', verse: VERSE },
  paused: { status: 'paused', verse: VERSE },
  failed: { status: 'error', verse: VERSE },
} as const;

const minutes = (m: number) => m * 60_000;
/** A timer at `ms` on its clock: running, or paused. */
function timerAt(ms: number, running: boolean, targetSeconds: number | null = null): ActiveReadingTimer {
  return {
    mode: targetSeconds ? 'countUp' : 'stopwatch',
    targetSeconds,
    startedAt: Date.now() - ms,
    date: '2026-12-04',
    accumulatedMs: running ? 0 : ms,
    runningSince: running ? Date.now() - ms : null,
    pagesVisited: [],
  } as unknown as ActiveReadingTimer;
}
const TIMERS = {
  none: null,
  'running 0:07': () => timerAt(7_000, true),
  'paused 0:00': () => timerAt(0, false),
  'running 12:34': () => timerAt(minutes(12) + 34_000, true),
  'paused 59:59': () => timerAt(minutes(59) + 59_000, false),
  'running 1:02:03': () => timerAt(minutes(62) + 3_000, true),
  'timed 25:00, at 24:59': () => timerAt(minutes(24) + 59_000, true, 25 * 60),
} as const;

const recorder = (phase: 'idle' | 'paused') =>
  ({
    phase,
    baseMs: phase === 'idle' ? 0 : minutes(12) + 5_000,
    segmentStartedAt: null,
    interrupted: false,
    start: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    finish: jest.fn(),
  }) as never;

/** What sits in the record slot: Recite's eye and mic (Revisely Dev), else the recorder's mic, or its paused recording. */
const RECORD = {
  'Recite (eye and mic)': () => (
    <>
      <BarButton icon="eye-off-outline" label="Hide the page" onPress={jest.fn()} testID="reader-eye" />
      <ReciteMic mode="check" onPress={jest.fn()} onLongPress={jest.fn()} />
    </>
  ),
  'the recorder': () => <RecordButton recorder={recorder('idle')} crowded={mockTimer != null} />,
  'a paused recording': () => <RecordButton recorder={recorder('paused')} crowded={mockTimer != null} />,
} as const;

/** The footer as the reader draws it (QuranReaderScreen), at a phone's width. */
function Footer({ width, audio, record, speed }: { width: number; audio: keyof typeof AUDIO; record: keyof typeof RECORD; speed: number }) {
  const recorderBusy = record === 'a paused recording';
  const compact = capsuleCompact({ width, crowded: recorderBusy || mockTimer != null, recording: false, timing: mockTimer != null });
  return (
    <View style={{ width, paddingHorizontal: FOOTER_PADDING }}>
      <PlayerCapsule
        player={player(AUDIO[audio] as PlayerControls['state'], speed)}
        page={282}
        compact={compact}
        surface={{ background: '#111111', border: '#333333' }}
        record={RECORD[record]()}
        timer={<TimerChip compact={compact} />}
      />
    </View>
  );
}

/** Every node with an onLayout, as React Native lays them out: the capsule as wide as the footer leaves it, the rest as they ask. */
function settle(view: ReturnType<typeof render>, room: number, fontScale: number) {
  for (let pass = 0; pass < 4; pass++) {
    const fire: { node: HostNode; width: number }[] = [];
    const walk = (n: HostNode | string | null) => {
      if (!n || typeof n === 'string') return;
      if (typeof n.props.onLayout === 'function') {
        fire.push({ node: n, width: n.props.testID === 'player-capsule' ? room : widthOf(n, fontScale) });
      }
      (n.children ?? []).forEach(walk);
    };
    walk(view.toJSON() as HostNode);
    if (fire.length === 0) return;
    act(() => {
      for (const { node, width } of fire) node.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height: 44 } } });
    });
  }
}

const cases = Object.keys(AUDIO).flatMap((audio) =>
  Object.keys(RECORD).flatMap((record) => Object.keys(TIMERS).map((timer) => [audio, record, timer] as const)),
) as [keyof typeof AUDIO, keyof typeof RECORD, keyof typeof TIMERS][];

afterEach(() => i18n.changeLanguage('en'));

describe.each(Object.entries(PHONES))('[READ-5] on an %s', (_, width) => {
  describe.each(SIZES.flatMap((s) => (['en', 'ar'] as const).map((lang) => [lang, s] as const)))('%s at ×%s', (lang, fontScale) => {
    it.each(cases)('audio %s, %s, timer %s: everything fits and the timer reads whole', async (audio, record, timer) => {
      await i18n.changeLanguage(lang);
      const make = TIMERS[timer];
      mockTimer = make ? make() : null;
      const room = width - 2 * FOOTER_PADDING;
      for (const speed of [1, 1.75]) {
        const view = render(<Footer width={width} audio={audio} record={record} speed={speed} />);
        settle(view, room, fontScale);
        const capsule = find(view.toJSON() as HostNode, 'player-capsule')!;
        // The reciter's name is one line and ends in "…" when long, as it always has (it does on every phone with a
        // timer): it only has to keep room for a few letters.
        const name = /^(Mishary|Rashid|Alafasy|\(Murattal\)) in (\d+) pt$/;
        const over = tooWide(capsule, room, fontScale).filter((w) => !(name.test(w) && Number(name.exec(w)![2]) >= NAME_MIN));
        expect(over).toEqual([]);
        // The timer and the record slot are always there, the clock as the timer has it.
        if (mockTimer) {
          const clock = view.getByTestId('timer-chip-clock');
          expect(clock.props.children).toMatch(/^\d+:\d\d(:\d\d)?$/);
        } else expect(view.getByTestId('timer-chip-idle')).toBeTruthy();
        if (record === 'Recite (eye and mic)') expect(view.getByTestId('recite-mic')).toBeTruthy();
        view.unmount();
      }
    });
  });
});

// [SESS-15] One clock on screen (Revisely Dev; Majd, Dec 7 2026: "now there's like essentially 2 timers going on"): beside a
// timer, a paused recording is its mic and stop, and a recording under way says "Recording", with no time of its own. Both fit
// the bar on every phone, at both sizes, in English and Arabic, the timer's clock whole.
describe.each(Object.entries(PHONES))('[READ-5][SESS-15] one clock, on an %s', (_, width) => {
  const { setOneClockForTests } = require('../../../lib/release/oneClock');
  beforeEach(() => setOneClockForTests(true));
  afterEach(() => setOneClockForTests(undefined));
  const room = width - 2 * FOOTER_PADDING;
  describe.each(SIZES.flatMap((s) => (['en', 'ar'] as const).map((lang) => [lang, s] as const)))('%s at ×%s', (lang, fontScale) => {
    it.each(Object.keys(AUDIO) as (keyof typeof AUDIO)[])('audio %s, a paused recording beside the timer: it fits, no time of its own', async (audio) => {
      await i18n.changeLanguage(lang);
      mockTimer = timerAt(minutes(9) + 51_000, false);
      const view = render(<Footer width={width} audio={audio} record="a paused recording" speed={1} />);
      settle(view, room, fontScale);
      const name = /^(Mishary|Rashid|Alafasy|\(Murattal\)) in (\d+) pt$/;
      const over = tooWide(find(view.toJSON() as HostNode, 'player-capsule')!, room, fontScale).filter((w) => !(name.test(w) && Number(name.exec(w)![2]) >= NAME_MIN));
      expect(over).toEqual([]);
      expect(view.getByTestId('timer-chip-clock').props.children).toBe('9:51');
      expect(view.queryByTestId('record-pill-time')).toBeNull();
      expect(view.getByTestId('record-stop')).toBeTruthy();
      view.unmount();
    });

    it('a recording under way beside the timer: "Recording", its pause and stop, and the timer whole in its own capsule', async () => {
      await i18n.changeLanguage(lang);
      mockTimer = timerAt(minutes(9) + 51_000, true);
      const live = { ...(recorder('paused') as object), phase: 'recording', segmentStartedAt: Date.now() } as never;
      const view = render(
        <View style={{ width, paddingHorizontal: FOOTER_PADDING }}>
          <PlayerCapsule
            player={player(AUDIO.off as PlayerControls['state'])}
            page={282}
            compact
            recording
            surface={{ background: '#111111', border: '#333333' }}
            record={<RecordButton recorder={live} crowded />}
            timer={<TimerChip compact />}
          />
        </View>,
      );
      // The recorder's capsule takes what the timer's leaves (PlayerCapsule's row: a gap of 8 between them).
      const side = widthOf(find(view.toJSON() as HostNode, 'player-capsule-side')!, fontScale);
      const recorderRoom = room - side - 8;
      expect(tooWide(find(view.toJSON() as HostNode, 'player-capsule')!, recorderRoom, fontScale)).toEqual([]);
      expect(view.getByTestId('recorder-recording').props.children).toBe(lang === 'en' ? 'Recording' : 'يسجّل');
      expect(view.queryByTestId('recorder-time')).toBeNull();
      expect(view.getByTestId('timer-chip-clock').props.children).toBe('9:51');
      view.unmount();
    });
  });
});

describe('[READ-5] his bar (Pro Max, Dec 4 2026: a reciter playing, Recite on, the timer running)', () => {
  it('previous / next fold; stop, the speed, ▶, Audio Options, the eye, the mic and the timer with its icon all show', () => {
    mockTimer = timerAt(7_000, true);
    const view = render(<Footer width={PHONES['Pro Max']} audio="playing" record="Recite (eye and mic)" speed={1} />);
    settle(view, PHONES['Pro Max'] - 2 * FOOTER_PADDING, 1);
    for (const id of ['player-stop', 'player-speed', 'player-play-pause', 'player-options', 'reader-eye', 'recite-mic', 'timer-chip-running'])
      expect(view.getByTestId(id)).toBeTruthy();
    expect(view.queryByTestId('player-previous')).toBeNull();
    expect(view.queryByTestId('player-next')).toBeNull();
    expect(view.getByTestId('icon-stopwatch-outline')).toBeTruthy();
    expect(view.getByTestId('timer-chip-clock').props.children).toBe('0:07');
  });

  it('with room for them, nothing folds (a Pro Max with nothing after the player but the recorder and the stopwatch)', () => {
    mockTimer = null;
    const view = render(<Footer width={PHONES['Pro Max']} audio="playing" record="the recorder" speed={1} />);
    settle(view, PHONES['Pro Max'] - 2 * FOOTER_PADDING, 1);
    for (const id of ['player-stop', 'player-speed', 'player-previous', 'player-play-pause', 'player-next', 'player-options'])
      expect(view.getByTestId(id)).toBeTruthy();
  });

  it('paused, it folds the same way: the timer stays whole', () => {
    mockTimer = timerAt(minutes(3), false);
    const view = render(<Footer width={PHONES['Pro Max']} audio="paused" record="Recite (eye and mic)" speed={1} />);
    settle(view, PHONES['Pro Max'] - 2 * FOOTER_PADDING, 1);
    expect(view.getByTestId('timer-chip-paused')).toBeTruthy();
    expect(view.getByTestId('timer-chip-clock').props.children).toBe('3:00');
    expect(tooWide(find(view.toJSON() as HostNode, 'player-capsule')!, PHONES['Pro Max'] - 2 * FOOTER_PADDING, 1)).toEqual([]);
  });
});
