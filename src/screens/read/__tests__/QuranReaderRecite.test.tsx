// The reader's one mic (Revisely Dev): Record, Recite, Check; the recite bar; marks and the hidden view.
import { setAccountDesignEnabledForTests } from '../../../lib/release/accountDesign';
import React from 'react';
import { AccessibilityInfo, Alert, Modal, StatusBar, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import QuranReaderScreen from '../QuranReaderScreen';
import { Sheet } from '../../../components/v2/Sheet';
import { resetReciteCheckSettingsForTests, setReciteCheckSettings } from '../../../lib/reciteCheck/settings';
import { HASBUK_MS } from '../../../components/reciteLive/HasbukNote';
import { setWordLineForTests } from '../../../lib/reciteLive/wordLine';
import type { LiveEvent } from '../../../lib/reciteLive/contract';
import { STOP_TRACE_KEY } from '../../../lib/reciteLive/stopTrace';
import { revealDelay, wordLetters } from '../../../lib/reciteLive/state';
import { versesOnPage } from '../../../lib/ayahBounds';
import { pickTest } from '../../../lib/reciteLive/testMe';
import { ayahKey, ayahsBetween } from '../../../lib/ayahKeys';
import { paletteV2 } from '../../../theme/v2';
import { setMarkCardLineForTests } from '../../../lib/release/markCardLine';
import { setMistakeDetectionReleasedForTests } from '../../../lib/release/mistakeDetection';
import { setDevAreaReleasedForTests } from '../../../lib/release/devFeatures';

// Its store-app cases are the store app before 1.0.5: Recite's extras off there (Revisely Dev has them either way).
beforeEach(() => setDevAreaReleasedForTests('reciteExtras', false));
afterEach(() => setDevAreaReleasedForTests('reciteExtras', undefined));

// The release's switch is the kill switch: these tests run with it as each says, and back to as it ships.
afterEach(() => setMistakeDetectionReleasedForTests(undefined));

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
// What a take tells Sentry (lib/reciteLive/takeReport, the Stop trace): watched, never sent.
jest.mock('@sentry/react-native', () => ({ ...jest.requireActual('@sentry/react-native'), captureMessage: jest.fn(), addBreadcrumb: jest.fn() }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: ({ children }: { children?: React.ReactNode }) => children ?? null }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'l', Medium: 'm', Heavy: 'h' },
  NotificationFeedbackType: { Success: 's' },
}));

// The page: draws what the screen puts behind and over it, so the test can see the marks and covers.
const mockPager: {
  /** Pages the screen turned to (scrollToPage). */
  scrolled: number[];
  /** The verses it highlights (a search result, a held verse, an ayah a take slipped into). */
  highlighted?: unknown;
  onPageChange?: (page: number) => void;
  onTapVerse?: (a: unknown) => boolean;
  onTapPoint?: (page: number, x: number, y: number, toWindow: (r: { x0: number; y0: number; x1: number; y1: number }) => unknown) => boolean;
  /** What the real pager draws a page again for: the page functions and the tap, as last given. */
  drawn?: Record<string, unknown>;
  /** The real pager's own key for drawing its pages again (a FlatList's extraData), as last given. */
  extraData?: string;
} = { scrolled: [] };
jest.mock('../../../components/MushafPager', () => {
  const { Pressable, View } = require('react-native');
  const React = require('react');
  return {
    MushafPager: React.forwardRef(
      (
        props: {
          onTap?: () => void;
          onPageChange?: (page: number) => void;
          onTapVerse?: (a: unknown) => boolean;
          onTapPoint?: (page: number, x: number, y: number, toWindow: (r: unknown) => unknown) => boolean;
          pageUnderlay?: (page: number, scale: number) => React.ReactNode;
          pageOverlay?: (page: number, scale: number, image: unknown) => React.ReactNode;
          pageAccessories?: (page: number, scale: number) => React.ReactNode;
          extraData?: string;
          highlightedAyah?: unknown;
        },
        ref: React.Ref<{ scrollToPage: (p: number) => boolean }>,
      ) => {
        mockPager.onPageChange = props.onPageChange;
        mockPager.drawn = { pageUnderlay: props.pageUnderlay, pageOverlay: props.pageOverlay, pageAccessories: props.pageAccessories, onTapPoint: props.onTapPoint };
        mockPager.extraData = props.extraData;
        mockPager.highlighted = props.highlightedAyah;
        mockPager.onTapVerse = props.onTapVerse;
        mockPager.onTapPoint = props.onTapPoint as never;
        React.useImperativeHandle(ref, () => ({
          scrollToPage: (p: number) => (mockPager.scrolled.push(p), props.onPageChange?.(p), true),
        }));
        return (
          <View>
            <Pressable accessibilityLabel="The page" onPress={props.onTap} />
            {props.pageUnderlay?.(379, 0.38)}
            {props.pageOverlay?.(379, 0.38, { uri: 'file:///379.png', width: 389, height: 629 })}
            {props.pageAccessories?.(379, 0.38)}
          </View>
        );
      },
    ),
  };
});
const mockNavigation = { goBack: jest.fn(), navigate: jest.fn(), push: jest.fn() };
// Whether the reader is the screen in front (Settings pushed over it is not).
const mockFocus = { focused: true };
// The reader's params: page 379 unless a test opens it otherwise (a search's result).
const mockRoute: { params: Record<string, unknown> } = { params: { pageNumber: 379 } };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ key: 'QuranReader-1', name: 'QuranReader', params: mockRoute.params }),
  useIsFocused: () => mockFocus.focused,
}));
jest.mock('../../../navigation/navigationRef', () => ({ navigateToActivityDay: jest.fn() }));
// Revo on for the account or not (RevoHost isn't mounted here), and where its sheet would open: the summary's row (REVO-25).
const mockRevo = { present: false };
jest.mock('../../../lib/revo/presence', () => ({ ...jest.requireActual('../../../lib/revo/presence'), useRevoPresent: () => mockRevo.present }));
jest.mock('../../../lib/revo/open', () => ({ openRevo: jest.fn() }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const mockState: {
  user: { previewTester?: boolean; id?: string } | null;
  dev: boolean;
  recordStart: jest.Mock;
  pages: { pageNumber: number; status: string }[];
  /** The reading timer (SESS-15's one clock): none unless a test starts one. */
  timer?: unknown;
} = {
  user: null,
  dev: true,
  recordStart: jest.fn(),
  pages: [],
};
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => mockState.dev }));
jest.mock('../../../context/ReadingTimerContext', () => ({
  useReadingTimer: () => ({
    timer: mockState.timer ?? null,
    start: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    finish: jest.fn(async () => true),
    discard: jest.fn(),
    notePage: jest.fn(),
    noteRevisedPages: jest.fn(),
  }),
  useNow: () => Date.now(),
}));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ user: mockState.user, pages: mockState.pages, saveUser: jest.fn() }) }));
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2, v2ThemeColors } = require('../../../theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false, 'indigo'), isDark: false, palette: paletteV2(false, 'indigo') }) };
});
jest.mock('../../../hooks/useVoiceRecorder', () => ({
  useVoiceRecorder: () => ({
    phase: 'idle',
    baseMs: 0,
    segmentStartedAt: null,
    interrupted: false,
    start: mockState.recordStart,
    pause: jest.fn(),
    resume: jest.fn(),
    finish: jest.fn(async () => undefined),
  }),
}));
jest.mock('../../../hooks/useKeepScreenOn', () => ({ useKeepScreenOn: () => {} }));
jest.mock('../../../lib/readingHistory', () => ({ appendReadingHistory: jest.fn() }));

// The microphone streams; the word data is the real asset.
let mockMic: { onAudio: (s: Int16Array) => void; onStop: (r: string) => void } | null = null;
jest.mock('../../../lib/recite/micSource', () => ({
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async (h: never) => {
    mockMic = h;
    return { stop: jest.fn(async () => undefined) };
  }),
}));
// The word data: the fixture, loaded as the screens load it. Read at once (getQuranWords) only where a test says it has
// loaded (Your recitation's phrase, RECITE-18).
const mockWordsLoaded = { on: false };
jest.mock('../../../lib/recite/quranWords', () => {
  const actual = jest.requireActual('../../../lib/recite/quranWords');
  const fixture = () => require('../../../lib/recite/__fixtures__/quranWords').quranWords();
  return { ...actual, loadQuranWords: async () => fixture(), getQuranWords: () => (mockWordsLoaded.on ? fixture() : null) };
});

// The checker: the test sends its events.
const mockLive: {
  start?: Record<string, unknown>;
  onEvent?: (e: LiveEvent) => void;
  onClose?: () => void;
  sent: unknown[];
  audio: number;
  clips: [number, number][];
  /** Ready in the tick the take starts (the phone's engine can be): 'connecting' is never drawn. */
  readyAtOnce?: Record<string, unknown>;
} = {
  sent: [],
  audio: 0,
  clips: [],
};
jest.mock('../../../lib/reciteCheck/service', () => ({
  ...jest.requireActual('../../../lib/reciteCheck/service'),
  warmUpReciteCheck: jest.fn(),
  sendLabel: jest.fn(async () => true),
}));
jest.mock('../../../lib/reciteLive/socket', () => ({
  socketFeed: () => (start: Record<string, unknown>, handlers: { onEvent: (e: LiveEvent) => void; onClose: () => void }) => {
    mockLive.start = start;
    mockLive.onEvent = handlers.onEvent;
    mockLive.onClose = handlers.onClose;
    if (mockLive.readyAtOnce) handlers.onEvent({ type: 'ready', ...mockLive.readyAtOnce } as LiveEvent);
    return {
      sendAudio: (pcm: Int16Array) => (mockLive.audio += pcm.length),
      send: (f: unknown) => mockLive.sent.push(f),
      hold: (on: boolean) => mockLive.sent.push({ hold: on }),
      close: jest.fn(),
      // The take's audio held on the phone (lib/reciteLive/socket's own test cuts it): the seconds asked for, as samples.
      audioClip: (from: number, to: number) => {
        mockLive.clips.push([from, to]);
        return new Int16Array(Math.round((to - from) * 16000));
      },
    };
  },
}));

// The mistake sound (lib/reciteLive/mistakeCue): when it plays is the module's own; its sound and tap are watched here.
jest.mock('../../../lib/reciteLive/mistakeCue', () => ({
  ...jest.requireActual('../../../lib/reciteLive/mistakeCue'),
  playCueSound: jest.fn(),
  playCueTap: jest.fn(),
}));

// Your recitation's clip as a file (lib/reciteLive/clipFile).
jest.mock('../../../lib/reciteLive/clipFile', () => ({ writeClip: jest.fn(() => 'file:///cache/recite-your-recitation.wav') }));

// A take kept as a recording: the file side is lib/reciteLive/takeRecording's own test.
const mockTake: { started: { day: string; page: number } | null; added: number; finished: number } = { started: null, added: 0, finished: 0 };
// Premium: the account's grant (lib/premium, its own test). A tester here has it unless a test says not.
const mockPremium = { has: true };
// Premium early access (PREM-1): config/app's switch, and the claim the intro's Get Premium makes while it's on.
const mockEarly = { on: false };
jest.mock('../../../lib/earlyAccess', () => ({
  ...jest.requireActual('../../../lib/earlyAccess'),
  useEarlyAccess: () => mockEarly.on,
  claimEarlyAccess: jest.fn(async () => {
    mockPremium.has = true;
  mockEarly.on = false;
    return true;
  }),
}));
jest.mock('../../../lib/premium', () => ({
  usePremium: () => ({ has: mockPremium.has, known: true, grant: null }),
  setDevPremium: jest.fn(async (on: boolean) => {
    mockPremium.has = on;
    return on;
  }),
  supportLinkUrl: jest.fn(async () => 'https://dev.revisely.app/apply/#c=one-time'),
  premiumErrorText: () => 'Something went wrong. Try again.',
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({ type: 'opened' })) }));

jest.mock('../../../lib/reciteLive/takeRecording', () => ({
  startTakeRecording: (opts: { day: string; page: number }) => {
    mockTake.started = opts;
    return {
      add: (pcm: Int16Array) => (mockTake.added += pcm.length),
      pageAt: () => undefined,
      finish: async () => {
        mockTake.finished += 1;
        return { day: opts.day, recordingId: 'rec-1' };
      },
    };
  },
}));

const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const A23 = words.verseFirstWord(27, 23);
const UTIYAT = A23 + 4;

const flush = () => act(async () => {});
/**
 * Waits for `check` to pass, 50 ms at a time inside act, as everything else here runs. waitFor polls outside act, where
 * this screen's re-renders through a sheet's 180 ms closing animation took 1.5 s on a laptop and past 4 s on a loaded CI
 * runner (the RMEM-6 delete test, Nov 17–18 2026). Inside act the same close takes about 0.1 s.
 */
async function settle(check: () => void, timeout = 5000): Promise<void> {
  const end = Date.now() + timeout;
  for (;;) {
    try {
      check();
      return;
    } catch (e) {
      if (Date.now() > end) throw e;
    }
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
  }
}
/**
 * The app goes to the background: every AppState listener hears it, as on a phone. (Taking the last one registered was
 * order-dependent: other hooks register theirs too, some after a promise.)
 */
const toBackground = () =>
  act(async () => {
    const { AppState } = require('react-native');
    for (const [type, listener] of (AppState.addEventListener as jest.Mock).mock.calls as [string, (s: string) => void][]) {
      if (type === 'change') listener('background');
    }
  });
// A real take's cursor has reached what it recited by its final answer (less than an ayah isn't a take: RECITE-27).
const event = (e: LiveEvent) =>
  act(async () => {
    if (e.type === 'ready') heardInTake = false;
    if (e.type === 'at' || e.type === 'said') heardInTake = true;
    // Not for a take whose start was never found, or one that says itself how far it got.
    if (e.type === 'done' && !heardInTake && e.result.start !== null && e.result.to > e.result.from) {
      mockLive.onEvent?.({ type: 'at', w: e.result.to - 1 });
    }
    mockLive.onEvent?.(e);
  });
let heardInTake = false;

/** After Stop the bar shows the take's result; nothing opens by itself (Nov 22 2026). A tap on it opens the summary. */
async function openResult() {
  fireEvent.press(screen.getByTestId('recite-result'));
  await flush();
}
/** What a view answers when it is asked where it is (measureInWindow): nothing, unless a test says. */
const mockNative = (() => {
  const native = require('react-native/jest/MockNativeMethods');
  return native.default ?? native;
})();
/** An element's style, flattened. */
const flatStyle = (el: { props: { style?: unknown } }): Record<string, unknown> => {
  const flat = (st: unknown): Record<string, unknown> => (Array.isArray(st) ? Object.assign({}, ...st.map(flat)) : ((st as Record<string, unknown>) ?? {}));
  return flat(el.props.style);
};
/** The card's player (lib/reciteLive/hearAudio): what it was given to play, and the last one made. */
const createdPlayers = () => (jest.requireMock('expo-audio').createAudioPlayer as jest.Mock).mock;
const playerUris = () => createdPlayers().calls.map((c: unknown[]) => (c[0] as { uri?: string } | null)?.uri).filter(Boolean);
const lastPlayer = () => createdPlayers().results.at(-1)!.value as { remove: jest.Mock; pause: jest.Mock; play: jest.Mock };

beforeEach(async () => {
  jest.clearAllMocks();
  mockState.user = { previewTester: true, id: 'u1' };
  mockState.dev = true;
  mockState.pages = [];
  mockLive.sent = [];
  mockLive.audio = 0;
  mockLive.clips = [];
  mockLive.readyAtOnce = undefined;
  mockWordsLoaded.on = false;
  mockLive.start = undefined;
  mockPager.scrolled = [];
  mockRoute.params = { pageNumber: 379 };
  mockMic = null;
  mockPremium.has = true;
  mockRevo.present = false;
  mockTake.started = null;
  mockTake.added = 0;
  mockTake.finished = 0;
  resetReciteCheckSettingsForTests();
  await AsyncStorage.clear();
  const audio = jest.requireMock('expo-audio');
  audio.getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
});

async function open() {
  render(<QuranReaderScreen />);
  await flush();
  await flush();
  fireEvent.press(screen.getByLabelText('The page'));
}

/**
 * A take: 'check' is Recite with Mark mistakes on. The checker finds the reciter started at the top of page 379
 * (An-Naml 23) unless `lock` says elsewhere, or null: still looking.
 */
async function startTake(mode: 'recite' | 'check', lock: number | null = A23) {
  setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: mode === 'check' });
  await open();
  fireEvent.press(screen.getByTestId('recite-mic'));
  await flush();
  await flush();
  await event({ type: 'ready', take: 't1', protocol: 6 });
  if (lock != null) {
    const r = words.ref(lock);
    await event({ type: 'locked', w: lock, s: r.sura, a: r.ayah });
  }
}

describe('the one mic (Revisely Dev)', () => {
  it('with the release switched off: outside the Dev app, or for non-testers, the reader keeps today’s record button', async () => {
    setMistakeDetectionReleasedForTests(false);
    mockState.dev = false;
    await open();
    expect(screen.getByLabelText('Record your recitation')).toBeTruthy();
    expect(screen.queryByTestId('recite-mic')).toBeNull();
    expect(screen.queryByTestId('reader-eye')).toBeNull();
  });

  it('[RECITE-32] a tester in the Dev app: one mic (no record button) and the eye; never two mics; Mark mistakes on from the start', async () => {
    await open();
    expect(screen.getByTestId('recite-mic')).toBeTruthy();
    expect(screen.getByLabelText('Recite and mark mistakes')).toBeTruthy();
    expect(screen.getByTestId('reader-eye')).toBeTruthy();
    expect(screen.queryByLabelText('Record your recitation')).toBeNull();
  });

  it('holding the mic: Record and Recite, with Mark mistakes under Recite (on from the start, no lock for a tester); Record starts the recorder and stays', async () => {
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    expect(screen.getByTestId('recite-mode-menu')).toBeTruthy();
    expect(screen.getByText('Just record your recitation')).toBeTruthy();
    expect(screen.getByText('The page follows you')).toBeTruthy();
    expect(screen.queryByTestId('recite-mode-check')).toBeNull();
    expect(screen.getByText('Mark mistakes')).toBeTruthy();
    expect(screen.getByTestId('recite-mistakes-on')).toBeTruthy();
    expect(screen.queryByTestId('recite-mistakes-locked')).toBeNull();
    fireEvent.press(screen.getByTestId('recite-mode-record'));
    expect(mockState.recordStart).toHaveBeenCalled();
    expect(screen.queryByTestId('recite-mode-menu')).toBeNull();
    expect(screen.getByLabelText('Record')).toBeTruthy();
    expect(screen.getByTestId('recite-mic-badge-record')).toBeTruthy();
  });

  it('opening the reader wakes the checker (and keeps it awake while it waits: useKeepCheckerWarm)', async () => {
    const { warmUpReciteCheck } = jest.requireMock('../../../lib/reciteCheck/service');
    (warmUpReciteCheck as jest.Mock).mockClear();
    await open();
    expect(warmUpReciteCheck).toHaveBeenCalledTimes(1);
  });

  it('the first take shows the AI notice; after I understand, it listens', async () => {
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    expect(screen.getByTestId('recite-notice-sheet')).toBeTruthy();
    expect(mockLive.start).toBeUndefined();
    fireEvent.press(screen.getByTestId('recite-notice-agree'));
    await flush();
    await flush();
    // Mark mistakes is on from the start (RECITE-32): the first take checks, it doesn't only follow.
    expect(mockLive.start).toMatchObject({ type: 'start', s: 27, a: 23, follow: false, letters: true, tajweed: false });
  });
});

describe('[SESS-15] one clock on screen (Revisely Dev): a take with the timer on shows the timer’s time', () => {
  // Majd, Dec 7 2026: "now there's like essentially 2 timers going on". The timer is the session's clock: a take's bar (and its
  // time beside the page) shows the timer's, with its red dot while it records, not the take's own from 0:00.
  const { setOneClockForTests } = require('../../../lib/release/oneClock');
  afterEach(() => {
    setOneClockForTests(undefined);
    mockState.timer = undefined;
  });

  it('the timer at 9:51 (paused): the bar says 9:51, not the take’s 0:01 (without a timer it is the take’s: “following along”)', async () => {
    setOneClockForTests(true);
    mockState.timer = { mode: 'stopwatch', targetSeconds: null, startedAt: Date.now() - 591_000, runningSince: null, accumulatedMs: 591_000, date: '2026-12-07', pagesVisited: [] };
    await startTake('recite', null);
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    expect(screen.getByTestId('recite-time').props.children).toBe('9:51');
  });

  it('the App Store app, until it ships: the take’s own time', async () => {
    setOneClockForTests(false);
    mockState.timer = { mode: 'stopwatch', targetSeconds: null, startedAt: Date.now() - 591_000, runningSince: null, accumulatedMs: 591_000, date: '2026-12-07', pagesVisited: [] };
    await startTake('recite', null);
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    expect(screen.getByTestId('recite-time').props.children).toBe('0:01');
  });
});

describe('Recite: following along', () => {
  it('the bar: the time, the last two words heard beside it, Stop; the page follows; no marks or score', async () => {
    await startTake('recite', null);
    expect(screen.getByTestId('recite-bar')).toBeTruthy();
    expect(screen.getByTestId('recite-status').props.children).toBe('Listening…');
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    expect(mockLive.audio).toBe(16000);
    expect(screen.getByTestId('recite-time').props.children).toBe('0:01');
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'at', w: A23 + 3 });
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'likely', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await event({ type: 'at', w: UTIYAT + 1 });
    expect(screen.getByTestId('recite-words')).toBeTruthy();
    // Where the reciter is: a flat grey band behind the whole ayah, every line of it (Majd, Nov 22 2026: "we should follow
    // how tarteel does it here"), and a firmer grey rectangle on the word being recited, word by word (Majd, Nov 22 2026:
    // "follow along is clearly shading each word … a boxed rectangle kinda that moves side to side").
    const { cursorBox } = require('../../../lib/reciteLive/geometry');
    const box = flatStyle(screen.getByTestId('live-word-box'));
    const cb = cursorBox(words, UTIYAT + 1);
    expect(box.backgroundColor).toBe(paletteV2(false, 'indigo').highlightFirm);
    expect(box.left as number).toBeCloseTo(cb.x0 * 0.38);
    expect(box.width as number).toBeCloseTo((cb.x1 - cb.x0) * 0.38);
    const { ayahBand } = require('../../../lib/reciteLive/geometry');
    const expected = ayahBand(379, 27, 23);
    const bands = screen.getAllByTestId('live-ayah-band').map(flatStyle);
    expect(bands).toHaveLength(expected.length);
    bands.forEach((b, i) => {
      expect(b.backgroundColor).toBe(paletteV2(false, 'indigo').highlight);
      expect(b.top as number).toBeCloseTo(expected[i].y0 * 0.38);
      expect(b.width as number).toBeCloseTo((expected[i].x1 - expected[i].x0) * 0.38);
    });
    expect(screen.queryByTestId('recite-score')).toBeNull();
    expect(screen.queryByTestId('live-mark-word')).toBeNull();
  });

  it('Stop: the checker’s final answer comes, then ✕ goes back to the player', async () => {
    await startTake('recite');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    expect(mockLive.sent).toContainEqual(expect.objectContaining({ type: 'end' }));
    expect(screen.getByLabelText('Checking')).toBeTruthy();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    fireEvent.press(screen.getByTestId('recite-close'));
    expect(screen.queryByTestId('recite-bar')).toBeNull();
    expect(screen.getByTestId('recite-mic')).toBeTruthy();
  });
});

describe('a checker whose said follows the voice, and a slow connection (Nov 22 2026)', () => {
  const barSays = () => screen.getByTestId('recite-middle').props.accessibilityLabel as string;

  const beginReady = async (ready: Record<string, unknown>) => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'ready', take: 't1', ...ready } as never);
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'at', w: A23 + 1 });
  };
  const wait = (ms: number) =>
    act(async () => {
      await new Promise((r) => setTimeout(r, ms));
    });

  it('[RECITE-6] a checker whose said follows the voice (ready.said "voice"): the word being said waits only as a late backstop (1.5–4 s)', async () => {
    await beginReady({ protocol: 9, said: 'voice' });
    const w = words.uthmani(A23 + 1);
    await wait(revealDelay(wordLetters(w), null) + 100);
    expect(barSays()).not.toContain(w);
    await wait(revealDelay(wordLetters(w), null, true) - revealDelay(wordLetters(w), null));
    expect(barSays()).toContain(w);
  });

  it('[RECITE-6] protocol 9 without it (a rollback) keeps the ordinary wait', async () => {
    await beginReady({ protocol: 9 });
    const w = words.uthmani(A23 + 1);
    await wait(revealDelay(wordLetters(w), null) + 100);
    expect(barSays()).toContain(w);
  });

  it('[RECITE-5] the bar says "Slow connection" once the checker is 3 s behind and falling behind, and stops once it catches up', async () => {
    await startTake('check');
    await act(async () => mockMic!.onAudio(new Int16Array(16000 * 5)));
    await event({ type: 'beat', t: 1, rx: 1 } as LiveEvent);
    expect(screen.queryByText('Slow connection')).toBeNull();
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    await event({ type: 'beat', t: 1.5, rx: 1.5 } as LiveEvent);
    expect(screen.getByText('Slow connection')).toBeTruthy();
    await event({ type: 'beat', t: 5, rx: 5.5 } as LiveEvent);
    expect(screen.queryByText('Slow connection')).toBeNull();
  });

  it('[RECITE-5] a resume onto another instance: its catch-up never says "Slow connection", the words stay; a slow connection after it still does', async () => {
    const slowText = 'Slow connection';
    await startTake('check');
    await act(async () => mockMic!.onAudio(new Int16Array(16000 * 12)));
    await event({ type: 'at', w: A23 + 3, t: 10 });
    await event({ type: 'beat', t: 10, rx: 11 } as LiveEvent);
    expect(screen.getByTestId('recite-words')).toBeTruthy();
    // The connection went quiet and the take resumed on another instance: it checks the take again from its start, its
    // held audio going out a slice at a time, far behind what was recorded (E2E flow 20's minute 5).
    await event({ type: 'ready', take: 't1', protocol: 6, from: 0 });
    for (const [t, rx] of [
      [1, 2],
      [3, 4],
      [3.5, 5],
      [6, 8],
    ]) {
      await act(async () => mockMic!.onAudio(new Int16Array(16000)));
      await event({ type: 'beat', t, rx } as LiveEvent);
      expect(screen.queryByText(slowText)).toBeNull();
      expect(screen.getByTestId('recite-words')).toBeTruthy();
    }
    // Caught up: measured afresh, and a connection that then falls behind says so again.
    await event({ type: 'beat', t: 10.5, rx: 13 } as LiveEvent);
    expect(screen.queryByText(slowText)).toBeNull();
    await act(async () => mockMic!.onAudio(new Int16Array(16000 * 4)));
    await event({ type: 'beat', t: 12, rx: 13.5 } as LiveEvent);
    await act(async () => mockMic!.onAudio(new Int16Array(16000 * 2)));
    await event({ type: 'beat', t: 12.5, rx: 14 } as LiveEvent);
    expect(screen.getByText(slowText)).toBeTruthy();
  });
});

describe('a take’s audio stays with the take, never a recording (RMEM-6)', () => {
  it('with Mark mistakes: the red dot while it records; Stop keeps it with the take, and no note says Recording saved', async () => {
    await startTake('check');
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    expect(mockTake.started?.page).toBe(379);
    expect(mockTake.started?.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mockTake.added).toBe(16000);
    expect(screen.getByTestId('recite-recording')).toBeTruthy();
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    expect(mockTake.finished).toBe(1);
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    expect(screen.getByTestId('take-summary')).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    fireEvent.press(screen.getByTestId('recite-close'));
    await flush();
    expect(screen.queryByText('Recording saved')).toBeNull();
    expect(screen.queryByTestId('recording-saved-undo')).toBeNull();
  });

  it('Recite alone keeps nothing: no audio, no dot, no note', async () => {
    await startTake('recite');
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    expect(mockTake.started).toBeNull();
    expect(screen.queryByTestId('recite-recording')).toBeNull();
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    fireEvent.press(screen.getByTestId('recite-close'));
    await flush();
    expect(screen.queryByText('Recording saved')).toBeNull();
  });

  // What reaches the account (nothing, or a tombstone) is useRememberTake's own test.
  it('the summary’s ⋯ deletes the take, after a confirm: its audio, and the summary closes', async () => {
    const recordings = require('../../../lib/recordings');
    const del = jest.spyOn(recordings, 'deleteRecording').mockResolvedValue(1);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await startTake('check');
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    fireEvent.press(screen.getByTestId('take-summary-more'));
    // An ActionSheet runs its action once the sheet has closed (iOS reports it).
    fireEvent.press(await screen.findByTestId('sheet-action-delete'));
    await act(async () => {
      screen.UNSAFE_getAllByType(Modal).forEach((m) => m.props.onDismiss?.());
    });
    await flush();
    expect(alert).toHaveBeenCalledWith('Delete this take?', expect.any(String), expect.any(Array));
    expect(del).toHaveBeenCalledWith('rec-1');
    // The summary is closed at once. Its sheet's own going (the closing animation, then the modal) is v2/Sheet's to
    // test: waiting for it here timed this screen's re-renders, about 1.5 s on a laptop and past the 4 s allowed on a
    // loaded CI runner (Nov 17–18 2026).
    const summary = screen.UNSAFE_getAllByType(Sheet).find((s) => s.props.testID === 'take-summary');
    expect(summary?.props.visible).toBe(false);
    del.mockRestore();
    alert.mockRestore();
  }, 15_000);

  it('“In today’s Recited” opens the take’s day in Activity, at its takes', async () => {
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    fireEvent.press(screen.getByTestId('take-summary-recited'));
    await flush();
    const { navigateToActivityDay } = jest.requireMock('../../../navigation/navigationRef');
    expect(navigateToActivityDay).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), undefined, 'recited');
  });

  it('the reader’s help tells of Recite (holding the mic), in place of its recording topic', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: false });
    await open();
    fireEvent.press(await screen.findByTestId('help-button-reader'));
    expect(await screen.findByTestId('help-sheet-reader')).toBeTruthy();
    expect(screen.getByTestId('help-topic-reader.recite')).toBeTruthy();
    expect(screen.queryByTestId('help-topic-reader.sitting')).toBeNull();
  });

  it('with no take open, the reader’s help leads to every Recite sheet, each shown in its place (Nov 16 2026)', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: false });
    await open();
    fireEvent.press(await screen.findByTestId('help-button-reader'));
    expect(await screen.findByTestId('help-sheet-reader')).toBeTruthy();
    for (const to of ['recite', 'reciteTake', 'reciteMemory', 'reciteTest']) expect(screen.getByTestId(`help-link-${to}`)).toBeTruthy();
    fireEvent.press(screen.getByTestId('help-link-reciteTest'));
    expect(await screen.findByTestId('help-sheet-reciteTest')).toBeTruthy();
    expect(screen.getByText('Test me and voice search')).toBeTruthy();
    expect(screen.getByTestId('help-topic-reciteTest.start')).toBeTruthy();
    // From there, the other Recite sheets; never Ask Revo (the reader's help, REVO-25).
    fireEvent.press(screen.getByTestId('help-link-reciteMemory'));
    expect(await screen.findByTestId('help-topic-reciteMemory.page')).toBeTruthy();
    expect(screen.queryByTestId('help-ask-revo')).toBeNull();
  });

  it('while a take is open, the ? tells how Recite works', async () => {
    await startTake('check');
    fireEvent.press(await screen.findByTestId('help-button-reader'));
    expect(await screen.findByTestId('help-sheet-recite')).toBeTruthy();
    expect(screen.getByText('How Recite works')).toBeTruthy();
    for (const id of ['recite.start', 'recite.marks', 'recite.card', 'recite.after']) {
      expect(screen.getByTestId(`help-topic-${id}`)).toBeTruthy();
    }
    // It's the reader's help: no "Ask Revo" (REVO-25), as flow 18's first shot of it showed there was.
    expect(jest.requireActual('../../../components/help/HelpSheet').NO_REVO.has('recite')).toBe(true);
    expect(screen.queryByTestId('help-ask-revo')).toBeNull();
  });

  it('Save recordings off: nothing is kept and there is no dot', async () => {
    setReciteCheckSettings('u1', { saveRecording: false });
    await startTake('recite');
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    expect(mockTake.started).toBeNull();
    expect(screen.queryByTestId('recite-recording')).toBeNull();
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    fireEvent.press(screen.getByTestId('recite-close'));
    await flush();
    expect(screen.queryByText('Recording saved')).toBeNull();
  });

  it('Recite again: the next take starts at once, with no note between', async () => {
    await startTake('recite');
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    fireEvent.press(screen.getByTestId('take-summary-again'));
    await flush();
    await flush();
    expect(screen.getByTestId('recite-bar')).toBeTruthy();
    expect(screen.queryByText('Recording saved')).toBeNull();
  });
});

describe('Check: marks as you recite', () => {
  it('a wrong word is highlighted on the page and, as heard, in the bar; the score by the page', async () => {
    await startTake('check');
    expect(mockLive.start).toMatchObject({ follow: false });
    expect(screen.getByTestId('recite-score')).toBeTruthy();
    await event({ type: 'said', upTo: UTIYAT });
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'likely', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await event({ type: 'at', w: UTIYAT + 1 });
    expect(screen.getByTestId('live-highlight-word')).toBeTruthy();
    expect(screen.getByTestId('live-mark-word').props.accessibilityLabel).toBe('Wrong word, وَأُوتِيَتْ');
    expect(screen.getByText('99.2%')).toBeTruthy();
    expect(screen.getByText('وَأُوهِيَتْ')).toBeTruthy();
    await event({ type: 'mark', mark: { id: 'b', w: A23 + 7, ayah: [27, 23], kind: 'harakat', sure: 'clear', slip: { expected: 'ٍ', heard: 'ٌّ' } } });
    expect(screen.getByText('98.5%')).toBeTruthy();
    expect(screen.getByTestId('live-mark-harakat')).toBeTruthy();
  });
});

describe('mistakes are highlights (Majd, Nov 15 2026: “only things we should show are highlites for mistakes 3 colors max”)', () => {
  const p = paletteV2(false, 'indigo');
  // With a card open the page is hidden from queries (accessibilityViewIsModal): look at hidden elements too.
  const bg = (testID: string) => flatStyle(screen.getByTestId(testID, { includeHiddenElements: true })).backgroundColor;

  it('behind the word in three colours: red for words, amber for slips, violet for tajweed; no red ink, dots or + discs', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'w', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await event({ type: 'mark', mark: { id: 'h', w: A23 + 7, ayah: [27, 23], kind: 'harakat', sure: 'clear', slip: { expected: 'ٍ', heard: 'ٌّ' } } });
    await event({ type: 'mark', mark: { id: 't', w: A23 + 1, ayah: [27, 23], kind: 'tajweed', rule: 'qalqalah', sure: 'clear' } });
    expect(bg('live-highlight-word')).toBe(p.markWord);
    expect(bg('live-highlight-slip')).toBe(p.markSlip);
    expect(bg('live-highlight-tajweed')).toBe(p.markTajweed);
    for (const kind of ['word', 'harakat', 'tajweed', 'skipped', 'letter']) expect(screen.queryByTestId(`live-ink-${kind}`)).toBeNull();
    expect(screen.queryByTestId('live-ink-gap')).toBeNull();
  });

  it('a word with a slip and a tajweed note shows the slip; an extra word is highlighted on the word before it', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'h', w: A23 + 7, ayah: [27, 23], kind: 'harakat', sure: 'clear', slip: { expected: 'ٍ', heard: 'ٌّ' } } });
    await event({ type: 'mark', mark: { id: 't', w: A23 + 7, ayah: [27, 23], kind: 'tajweed', rule: 'qalqalah', sure: 'clear' } });
    expect(screen.getAllByTestId('live-highlight-slip')).toHaveLength(1);
    expect(screen.queryByTestId('live-highlight-tajweed')).toBeNull();
    await event({ type: 'mark', mark: { id: 'x', w: A23 + 2, ayah: [27, 23], kind: 'added', sure: 'clear', heard: 'وَ' } });
    expect(bg('live-highlight-word')).toBe(p.markWord);
    expect(screen.getByTestId('live-mark-added').props.accessibilityLabel).toBe(`Extra word, after ${words.uthmani(A23 + 2)}`);
  });

  it('[RECITE-29] off (outside Revisely Dev): the start frame doesn’t ask for word frames', async () => {
    setWordLineForTests(false);
    try {
      await startTake('recite');
      expect(mockLive.start?.words).toBeUndefined();
    } finally {
      setWordLineForTests();
    }
  });

  it('[RECITE-29] on: it asks, and with `ready.words` the bar writes each word as it finishes, not as the cursor lands', async () => {
    setWordLineForTests(true);
    try {
      await startTake('recite');
      expect(mockLive.start?.words).toBe(true);
      await event({ type: 'ready', take: 't1', protocol: 10, words: true } as LiveEvent);
      const barSays = () => screen.getByTestId('recite-middle').props.accessibilityLabel as string;
      await event({ type: 'at', w: A23 + 2 });
      expect(barSays()).not.toContain(words.uthmani(A23 + 1));
      await event({ type: 'word', w: A23 + 1, v: 0, s: 16000, e: 24000 } as LiveEvent);
      expect(barSays()).toContain(words.uthmani(A23 + 1));
      expect(barSays()).not.toContain(words.uthmani(A23 + 2));
      await event({ type: 'word', w: A23 + 2, v: 1, s: 25000, e: 30000, sub: true } as LiveEvent);
      expect(barSays()).not.toContain(words.uthmani(A23 + 2));
    } finally {
      setWordLineForTests();
    }
  });

  it('[RECITE-28] the page shown: the word being said waits in the bar, and joins when the reciter pauses', async () => {
    await startTake('recite');
    const barSays = () => screen.getByTestId('recite-middle').props.accessibilityLabel as string;
    await event({ type: 'at', w: A23 + 1 });
    await event({ type: 'at', w: A23 + 2 });
    const w = words.uthmani(A23 + 2);
    expect(barSays()).toContain(words.uthmani(A23 + 1));
    expect(barSays()).not.toContain(w);
    await act(async () => {
      await new Promise((r) => setTimeout(r, revealDelay(wordLetters(w), null) + 100));
    });
    expect(barSays()).toContain(w);
  });

  it('the bar: a mistake is the page’s highlight behind the word in ink; the following ink is only the newest word said', async () => {
    await startTake('check');
    await event({ type: 'said', upTo: UTIYAT });
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await event({ type: 'at', w: UTIYAT + 2 });
    const wrong = flatStyle(screen.getByTestId('recite-word-wrong'));
    expect(wrong.backgroundColor).toBe(p.markWord);
    expect(wrong.color).toBe(p.text);
    expect(flatStyle(screen.getByTestId('recite-word-current')).color).toBe(p.followInk);
  });

  it('the mark a card is open for: a firmer shade of its own colour, back to its own when the card closes', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'h', w: A23 + 7, ayah: [27, 23], kind: 'harakat', sure: 'clear', slip: { expected: 'ٍ', heard: 'ٌّ' } } });
    const { wordBox } = require('../../../lib/reciteLive/geometry');
    const b = wordBox(words, A23 + 7);
    await act(async () => {
      mockPager.onTapPoint?.(379, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (r: { x0: number; y0: number; x1: number; y1: number }) => ({
        x: r.x0,
        y: r.y0 + 100,
        width: r.x1 - r.x0,
        height: r.y1 - r.y0,
      }));
    });
    expect(screen.getByTestId('mark-card')).toBeTruthy();
    expect(bg('live-highlight-slip-picked')).toBe(p.markSlipFirm);
    await act(async () => fireEvent(screen.getByTestId('mark-card-backdrop'), 'responderGrant'));
    expect(bg('live-highlight-slip')).toBe(p.markSlip);
    // A soft wash, not a box (Majd, Nov 21 2026: Tarteel's "blurb or splash"): a pill whose edge fades out in its own
    // colour, wider than the word.
    const wash = flatStyle(screen.getByTestId('live-highlight-slip', { includeHiddenElements: true }));
    expect(wash.borderRadius).toBeCloseTo((wash.height as number) / 2);
    expect(wash.boxShadow).toEqual([expect.objectContaining({ offsetX: 0, offsetY: 0, color: p.markSlip })]);
    const shadow = (wash.boxShadow as { blurRadius: number; spreadDistance: number }[])[0];
    expect((wash.left as number) - shadow.spreadDistance - shadow.blurRadius).toBeLessThan(b.x0 * 0.38);
    expect((wash.left as number) + (wash.width as number) + shadow.spreadDistance + shadow.blurRadius).toBeGreaterThan(b.x1 * 0.38);
  });

  it('[RECITE-21] hidden mid-take keeps everything behind the reciter and hides what is ahead; hidden after the take hides everything', async () => {
    // Majd, Nov 22 2026, of Tarteel's: "do the same".
    const A25 = words.verseFirstWord(27, 25);
    await startTake('check', null);
    await event({ type: 'locked', w: A25, s: 27, a: 25 });
    await event({ type: 'said', upTo: A25 + 2 });
    await event({ type: 'at', w: A25 + 3 });
    await event({ type: 'mark', mark: { id: 'm', w: A25 + 1, ayah: [27, 25], kind: 'word', sure: 'clear', heard: 'x', heardExact: false } });
    // A word shows when no cover is over its middle (the page's own ink, through the covers' openings).
    const drawn = (w: number) => {
      const r = words.rect(w);
      const mid = ((r.x0 + r.x1) / 2) * 0.38;
      const { pageLines } = require('../../../lib/recite/pageLines');
      const l = pageLines(379).find((x: { line: number }) => x.line === words.lineOf(w));
      const y = ((l.y0 + l.y1) / 2) * 0.38;
      return !screen.queryAllByTestId('hidden-cover').some((c) => {
        const st = flatStyle(c);
        return (st.left as number) <= mid && mid <= (st.left as number) + (st.width as number) && (st.top as number) <= y && y <= (st.top as number) + (st.height as number);
      });
    };
    fireEvent.press(screen.getByTestId('recite-eye'));
    const [from] = words.pageRange(379);
    // Behind the reciter: the page's words before the start, and the words recited.
    for (const w of [from, A23, A25 - 1, A25, A25 + 1]) expect(drawn(w)).toBe(true);
    // Ahead: hidden.
    for (const w of [A25 + 4, A25 + 6]) expect(drawn(w)).toBe(false);
    // Stopped: the page stays as it is until it is switched again; switched to hidden after the take, it hides everything,
    // its mistakes still marked.
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A25, to: A25 + 3, secs: 6, marks: [], score: null } });
    expect(drawn(A25)).toBe(true);
    const eye = screen.queryByTestId('recite-eye') ?? screen.getByTestId('reader-eye');
    fireEvent.press(eye);
    fireEvent.press(screen.queryByTestId('recite-eye') ?? screen.getByTestId('reader-eye'));
    for (const w of [from, A23, A25, A25 + 1]) expect(drawn(w)).toBe(false);
  });

  it('[RECITE-20] the hidden view: going back to a word already shown, the following ink goes back with the reciter; nothing hides again', async () => {
    await startTake('check', null);
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'said', upTo: A23 + 4 });
    await event({ type: 'at', w: A23 + 5 });
    const { wordBox } = require('../../../lib/reciteLive/geometry');
    const { onPixels } = require('../../../components/reciteLive/HiddenInkLayer');
    const inkLeft = () => flatStyle(screen.getByTestId('live-follow-ink')).left as number;
    const leftOf = (w: number) => onPixels(wordBox(words, w), 0.38).left;
    const covered = () => screen.queryAllByTestId('hidden-cover').length;
    expect(inkLeft()).toBeCloseTo(leftOf(A23 + 4));
    const before = covered();
    // Majd, Dec 9 2026: "it doesn't even follow me if I go back at all". Back two words: the ink is on the word they're on.
    await event({ type: 'at', w: A23 + 2 });
    expect(inkLeft()).toBeCloseTo(leftOf(A23 + 2));
    expect(covered()).toBe(before);
    // On again: it follows them forward, and past the furthest word shown as before.
    await event({ type: 'at', w: A23 + 3 });
    expect(inkLeft()).toBeCloseTo(leftOf(A23 + 3));
    await event({ type: 'at', w: A23 + 6 });
    expect(inkLeft()).toBeCloseTo(leftOf(A23 + 5));
  });

  it('[RECITE-20] the hidden view: the newest word shown in the following ink over its own, the ones before in the page’s ink; no band or wash', async () => {
    await startTake('check', null);
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'said', upTo: A23 + 2 });
    await event({ type: 'at', w: A23 + 3 });
    const { wordBox } = require('../../../lib/reciteLive/geometry');
    // Majd, Nov 22 2026: "i dont see the words being a different color as its recited with page hidden". The page's own
    // image, tinted, seen through the newest word's box only (the word before it isn't inked), no wider: a unit more showed
    // the next word's edge, still hidden, in green (Majd, Nov 26 2026; BEHAVIOUR.md RECITE-20).
    // On the screen's pixels, as the covers beside it are (onPixels: Majd, Dec 7 2026, the white specks), the image drawn
    // from the same corner so the page's ink stays in place.
    const { onPixels } = require('../../../components/reciteLive/HiddenInkLayer');
    const ink = flatStyle(screen.getByTestId('live-follow-ink'));
    const box = wordBox(words, A23 + 2);
    const at = onPixels(box, 0.38);
    expect(ink.left).toBeCloseTo(at.left);
    expect(ink.width).toBeCloseTo(at.width);
    expect(Math.abs((ink.left as number) - box.x0 * 0.38)).toBeLessThanOrEqual(0.25);
    expect(ink.overflow).toBe('hidden');
    const image = screen.getByTestId('live-follow-ink-image');
    expect(image.props.source).toEqual({ uri: 'file:///379.png' });
    expect(flatStyle(image)).toMatchObject({ tintColor: p.followInk, width: 389, height: 629, left: -at.left });
    expect(screen.queryAllByTestId('live-follow-ink')).toHaveLength(1);
    expect(screen.queryByTestId('live-word-box')).toBeNull();
    expect(screen.queryAllByTestId('live-ayah-band')).toHaveLength(0);
    expect(screen.queryAllByTestId('hidden-band')).toHaveLength(0);
    // A word with a mark keeps its wash, in the page's ink: the mark says more than where the reciter is.
    await event({ type: 'mark', mark: { id: 'm', w: A23 + 2, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'x', heardExact: false } });
    expect(screen.queryByTestId('live-follow-ink')).toBeNull();
    expect(bg('live-highlight-word')).toBe(p.markWord);
    // The next word said: it takes the ink.
    await event({ type: 'said', upTo: A23 + 3 });
    expect(flatStyle(screen.getByTestId('live-follow-ink')).left).toBeCloseTo(onPixels(wordBox(words, A23 + 3), 0.38).left);
    // The page shown: no ink, only the band.
    fireEvent.press(screen.getByTestId('recite-eye'));
    expect(screen.queryByTestId('live-follow-ink')).toBeNull();
    expect(screen.queryAllByTestId('live-ayah-band').length).toBeGreaterThan(0);
  });

  it('something else said in the next word’s slot (`off`): its cover turns red, its text still hidden, until it’s said', async () => {
    await startTake('recite', null);
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'at', w: A23 + 3 });
    await event({ type: 'said', upTo: A23 + 3 });
    expect(screen.queryByTestId('live-off')).toBeNull();
    await event({ type: 'off', w: A23 + 4 });
    // Recite's red (the word-mistake highlight), over the cover: no new colour, never a mark.
    expect(bg('live-off')).toBe(p.markWord);
    expect(screen.queryAllByTestId(/^live-mark-/)).toHaveLength(0);
    // Said right: it goes.
    await event({ type: 'at', w: A23 + 4 });
    expect(screen.queryByTestId('live-off')).toBeNull();
  });

  it('`off` with the page shown draws nothing (you see the words there)', async () => {
    await startTake('recite', null);
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'at', w: A23 + 3 });
    await event({ type: 'off', w: A23 + 4 });
    expect(screen.queryByTestId('live-off')).toBeNull();
  });
});

describe('a take starts anywhere on the page (Majd, Nov 14 2026)', () => {
  // "it should assume it's anywhere on that page and so when the user starts reciting maybe midway through the page it
  // should start from there." Page 379 runs An-Naml 23 to its last ayah; An-Naml 25 is its third.
  const A25 = words.verseFirstWord(27, 25);
  const A26 = words.verseFirstWord(27, 26);
  const lastAyah = (page: number) => {
    const v = versesOnPage(page);
    return [v[v.length - 1].sura, v[v.length - 1].ayah];
  };
  const done = (extra: Record<string, unknown> = {}) =>
    event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A26 + 3, secs: 12, marks: [], score: null, ...extra } });

  it('the start frame names the page (its first ayah to its last), so the checker looks for where the reciter started', async () => {
    await startTake('recite', null);
    expect(mockLive.start).toMatchObject({ s: 27, a: 23, startBy: lastAyah(379) });
  });

  it('until the start is found: Listening…, no cursor or highlight, no score', async () => {
    await startTake('check', null);
    expect(screen.getByTestId('recite-status').props.children).toBe('Listening…');
    expect(screen.queryByTestId('recite-words')).toBeNull();
    expect(screen.queryByTestId('live-word-box')).toBeNull();
    // Never on the page's top line by default: the checker hasn't said where the reciter is.
    expect(screen.queryAllByTestId('live-ayah-band')).toHaveLength(0);
    expect(screen.queryByTestId('recite-score')).toBeNull();
  });

  it('found in the middle of the page: the cursor shows there, the score begins there, VoiceOver hears where; the page stays', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await startTake('check', null);
    await event({ type: 'locked', w: A25, s: 27, a: 25 });
    // The page shown: the band behind the ayah found and the box on its word.
    expect(screen.queryAllByTestId('live-ayah-band').length).toBeGreaterThan(0);
    expect(screen.getByTestId('live-word-box')).toBeTruthy();
    // The bar names it once it has been said (RECITE-28).
    expect(screen.queryByTestId('recite-words')).toBeNull();
    await event({ type: 'at', w: A25 + 1 });
    expect(screen.getByTestId('recite-words')).toBeTruthy();
    expect(screen.getByTestId('recite-score')).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Started at An-Naml, 3rd page · middle');
    expect(mockPager.scrolled).toEqual([]);
  });

  it('found on the page before: the page turns to it', async () => {
    await startTake('recite', null);
    const a22 = words.verseFirstWord(27, 22);
    expect(words.pageOf(a22)).toBe(378);
    await event({ type: 'locked', w: a22, s: 27, a: 22 });
    expect(mockPager.scrolled).toEqual([378]);
  });

  it('[RECITE-30] the page’s last ayah said: the next page shows at once and waits', async () => {
    await startTake('recite', null);
    await event({ type: 'locked', w: A25, s: 27, a: 25 });
    const page = words.pageOf(A25);
    const last = words.pageRange(page)[1] - 1;
    await event({ type: 'at', w: last });
    expect(mockPager.scrolled).toEqual([]);
    await event({ type: 'said', upTo: last });
    expect(mockPager.scrolled).toEqual([page + 1]);
    // The reciter then begins the next page: nothing more turns.
    await event({ type: 'at', w: last + 1 });
    await event({ type: 'said', upTo: last + 1 });
    expect(mockPager.scrolled).toEqual([page + 1]);
  });

  it('[RECITE-48] the page turns back only once the place holds on the page before for 1.5 s; never for its last word', async () => {
    const wait = (ms: number) =>
      act(async () => {
        await new Promise((r) => setTimeout(r, ms));
      });
    await startTake('recite', null);
    await event({ type: 'locked', w: A25, s: 27, a: 25 });
    const page = words.pageOf(A25);
    const last = words.pageRange(page)[1] - 1;
    await event({ type: 'at', w: last });
    await event({ type: 'said', upTo: last });
    await event({ type: 'at', w: last + 1 });
    expect(mockPager.scrolled).toEqual([page + 1]);
    // A step of two words back over the edge, gone again within a second: the page stays.
    await event({ type: 'at', w: last - 1 });
    await wait(700);
    expect(mockPager.scrolled).toEqual([page + 1]);
    await event({ type: 'at', w: last + 2 });
    await wait(1100);
    expect(mockPager.scrolled).toEqual([page + 1]);
    // Back on the page before's last word, however long: its next page is the one to show (RECITE-30).
    await event({ type: 'at', w: last });
    await wait(1700);
    expect(mockPager.scrolled).toEqual([page + 1]);
    // Further back, and held: the page turns back, 1.5 s from the step, even as the place moves on that page.
    await event({ type: 'at', w: last - 6 });
    await wait(900);
    await event({ type: 'at', w: last - 5 });
    expect(mockPager.scrolled).toEqual([page + 1]);
    await wait(800);
    expect(mockPager.scrolled).toEqual([page + 1, page]);
    // On again: the next page shows at once, as before.
    await event({ type: 'at', w: last + 1 });
    expect(mockPager.scrolled).toEqual([page + 1, page, page + 1]);
  });

  it('nothing before the start is skipped, and the summary names the passage from where the reciter started', async () => {
    await startTake('check', null);
    await event({ type: 'locked', w: A25, s: 27, a: 25 });
    const skipped = { id: 'k', w: A23 + 2, ayah: [27, 23] as [number, number], kind: 'skipped' as const, sure: 'clear' as const };
    await event({ type: 'mark', mark: skipped });
    expect(screen.queryByTestId('live-mark-skipped')).toBeNull();
    await event({ type: 'at', w: A26 + 1 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await done({ start: A25, marks: [skipped] });
    await settle(() => expect(screen.getByTestId('recite-result')).toBeTruthy());
    // Where the whole result doesn't fit beside its score's pill, the bar has the mistakes alone (RECITE-34).
    const size = (id: string, width: number) => act(async () => fireEvent(screen.getByTestId(id, { includeHiddenElements: true }), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 30 } } }));
    const whole = screen.getByTestId('recite-measure', { includeHiddenElements: true }).props.children as string;
    expect(whole).toMatch(/^[\d.]+% · .*mistake/);
    await size('recite-middle', 80);
    await size('recite-measure', 126);
    expect(screen.getByText(whole.split(' · ')[1], { exact: false })).toBeTruthy();
    expect(screen.queryAllByText(whole)).toHaveLength(0);
    await openResult();
    const passage = String(screen.getByTestId('take-summary-passage').props.children);
    expect(passage).toMatch(/^An.Naml,\s3rd\spage\s·\smiddle\s·\s/);
    expect(screen.queryByTestId('take-summary-finding-skipped')).toBeNull();
  });

  it('a checker that doesn’t look for the start (protocol 5) begins at the page’s first ayah at once, as before', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'ready', take: 't1', protocol: 5 });
    expect(screen.getByTestId('recite-score')).toBeTruthy();
    await event({ type: 'at', w: A23 + 2 });
    await event({ type: 'at', w: A23 + 9 }); // a take needs at least a line's worth of a long ayah (RECITE-27)
    fireEvent.press(screen.getByTestId('recite-stop'));
    await done();
    await settle(() => expect(screen.getByTestId('recite-result')).toBeTruthy());
    await openResult();
    expect(String(screen.getByTestId('take-summary-passage').props.children)).toMatch(/^An.Naml,\s3rd\spage\s·\sstart\s·\s/);
  });

  it('never found: it fails silently (Majd, Nov 14 2026): Stop just ends the take, with no summary or message', async () => {
    const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    await startTake('recite', null);
    expect(screen.getByTestId('recite-status').props.children).toBe('Listening…');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await done({ start: null });
    await flush();
    expect(screen.queryByTestId('take-summary')).toBeNull();
    expect(screen.queryByTestId('recite-bar')).toBeNull();
    expect(screen.getByTestId('recite-mic')).toBeTruthy();
    expect(spoken).not.toHaveBeenCalled();
  });

  it('never found, with VoiceOver or TalkBack: one line is said once the microphone is off; the screen is the same (Majd, Nov 15 2026)', async () => {
    const enabled = AccessibilityInfo.isScreenReaderEnabled as jest.Mock;
    enabled.mockImplementation(async () => true);
    const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    try {
      await startTake('recite', null);
      await act(async () => mockMic!.onAudio(new Int16Array(16000)));
      expect(spoken).not.toHaveBeenCalled();
      fireEvent.press(screen.getByTestId('recite-stop'));
      await done({ start: null });
      await flush();
      // Once (the take's recording is announced after it, as after any take).
      expect(spoken.mock.calls.map((c) => c[0]).filter((t) => t === 'Couldn’t follow that take. Try starting at the top of the page.')).toHaveLength(1);
      expect(screen.queryByTestId('take-summary')).toBeNull();
      expect(screen.queryByTestId('recite-bar')).toBeNull();
      expect(screen.getByTestId('recite-mic')).toBeTruthy();
    } finally {
      enabled.mockImplementation(async () => false);
    }
  });

  it('found, with VoiceOver: nothing of the kind is said', async () => {
    const enabled = AccessibilityInfo.isScreenReaderEnabled as jest.Mock;
    enabled.mockImplementation(async () => true);
    const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    try {
      await startTake('recite');
      fireEvent.press(screen.getByTestId('recite-stop'));
      await done({ start: A23 });
      await flush();
      expect(spoken.mock.calls.map((c) => c[0])).not.toContain('Couldn’t follow that take. Try starting at the top of the page.');
    } finally {
      enabled.mockImplementation(async () => false);
    }
  });

  it('a page turned by hand before the start is found: the checker looks on that page instead', async () => {
    await startTake('recite', null);
    await act(async () => mockPager.onPageChange?.(380));
    expect(mockLive.sent).toContainEqual({ type: 'seek', w: words.pageRange(380)[0], startBy: lastAyah(380) });
  });

  it('a page turned by hand once reciting: Listening… while the checker looks on that page, then the cursor where it finds you', async () => {
    await startTake('recite', A25);
    await event({ type: 'at', w: A25 + 2 });
    await act(async () => mockPager.onPageChange?.(380));
    expect(mockLive.sent).toContainEqual({ type: 'seek', w: words.pageRange(380)[0], startBy: lastAyah(380) });
    expect(screen.getByTestId('recite-status').props.children).toBe('Listening…');
    await event({ type: 'locked', w: words.pageRange(380)[0] + 20, s: 27, a: 40 });
    expect(screen.getByTestId('recite-words')).toBeTruthy();
  });

  it('a checker that doesn’t look: a page turned by hand only says where the page starts, as before', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: false });
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'ready', take: 't1', protocol: 5 });
    await act(async () => mockPager.onPageChange?.(380));
    expect(mockLive.sent).toContainEqual({ type: 'seek', w: words.pageRange(380)[0] });
  });


  it('‹ on a hidden page after a start mid-page shows the reciter’s word, not the page’s first', async () => {
    await startTake('recite', null);
    await event({ type: 'locked', w: A25, s: 27, a: 25 });
    fireEvent.press(screen.getByTestId('recite-eye'));
    fireEvent.press(screen.getByTestId('recite-next-word'));
    // The word being recited stays hidden until it's said (RECITE-6), so ‹ shows it; An-Naml 23 and 24 stay hidden.
    expect(mockLive.sent).toEqual([{ type: 'hint', w: A25, what: 'word' }]);
  });
});

describe('the hidden view (the eye on the bar)', () => {
  // A word shows when no cover is over its middle (the page's own ink, through the covers' openings).
  const uncovered = (w: number) => {
    const { pageLines } = require('../../../lib/recite/pageLines');
    const r = words.rect(w);
    const mid = ((r.x0 + r.x1) / 2) * 0.38;
    const l = pageLines(379).find((x: { line: number }) => x.line === words.lineOf(w));
    const y = ((l.y0 + l.y1) / 2) * 0.38;
    return !screen.queryAllByTestId('hidden-cover').some((c) => {
      const st = flatStyle(c);
      return (st.left as number) <= mid && mid <= (st.left as number) + (st.width as number) && (st.top as number) <= y && y <= (st.top as number) + (st.height as number);
    });
  };

  it('[RECITE-20] hidden, the page is ready at once: the markers open, nothing of the page drawn again', async () => {
    // Majd's Dev take, Nov 22 2026: "when i click the button to hide the mushaf, the page starts off blank then starts
    // filling in the verse number bubbles one by one -- it should just appear ready from the start like it was before".
    await open();
    fireEvent.press(screen.getByTestId('reader-eye'));
    const { pageLines } = require('../../../lib/recite/pageLines');
    const { onPixels } = require('../../../components/reciteLive/HiddenInkLayer');
    const covers = screen.getAllByTestId('hidden-cover').map(flatStyle);
    for (const l of pageLines(379)) {
      for (const [a, b] of l.markers as [number, number][]) {
        const y = ((l.y0 + l.y1) / 2) * 0.38;
        // The opening on the screen's pixels, as the covers are (onPixels).
        const hole = onPixels({ x0: a, x1: b, y0: l.y0, y1: l.y1 }, 0.38);
        for (const c of covers) {
          const inRow = (c.top as number) <= y && y <= (c.top as number) + (c.height as number);
          const overlap = Math.min((c.left as number) + (c.width as number), hole.left + hole.width) - Math.max(c.left as number, hole.left);
          // A cover may meet a marker's opening at its edge (to a rounding), never reach into it at its middle row.
          if (inRow) expect(overlap).toBeLessThanOrEqual(1e-9);
        }
      }
    }
    // The markers and words come from the page's own image under the covers: no copy of it is waiting to load.
    expect(screen.queryAllByTestId('hidden-marker')).toHaveLength(0);
    expect(screen.queryAllByTestId('hidden-shown')).toHaveLength(0);
    expect(screen.queryByTestId('live-follow-ink')).toBeNull();
  });

  it('[RECITE-21] when a take stops, the verses recited stay shown with the one revealed by hand', async () => {
    // Majd's Dev take, Nov 22 2026: "i recited the first verse with page hidden then clicked to reveal the next verse and
    // then ended the session ... it should show me the first two verses revealed since that's what i recited".
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-eye'));
    const [, end23] = words.verseRange(27, 23);
    await event({ type: 'said', upTo: end23 - 1 });
    await event({ type: 'at', w: end23 });
    fireEvent.press(screen.getByTestId('recite-whole-ayah'));
    const [from24, end24] = words.verseRange(27, 24);
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: end23, secs: 20, marks: [], score: null } as never });
    // The take closed: what it recited stays, with the ayah revealed.
    const close = screen.queryByTestId('recite-close');
    if (close) fireEvent.press(close);
    await flush();
    for (const w of [A23, A23 + 3, end23 - 1, from24, end24 - 1]) expect(uncovered(w)).toBe(true);
    // Hidden again after the take: everything hides (RECITE-21).
    fireEvent.press(screen.queryByTestId('recite-eye') ?? screen.getByTestId('reader-eye'));
    fireEvent.press(screen.queryByTestId('recite-eye') ?? screen.getByTestId('reader-eye'));
    for (const w of [A23, end23 - 1, from24]) expect(uncovered(w)).toBe(false);
  });

  it('[RECITE-21] the word said last before Stop, shown once the take stops, stays shown once it is closed', async () => {
    // It showed at Stop and hid again on ✕ (Dec 9 2026): what was kept was only what the take had decided while it ran.
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-eye'));
    const [, end23] = words.verseRange(27, 23);
    await event({ type: 'said', upTo: end23 - 1 });
    await event({ type: 'at', w: end23 });
    // Still being said: hidden (RECITE-6).
    expect(uncovered(end23)).toBe(false);
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    expect(uncovered(end23)).toBe(true);
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: end23, secs: 20, marks: [], score: null } as never });
    expect(uncovered(end23)).toBe(true);
    const close = screen.queryByTestId('recite-close');
    if (close) fireEvent.press(close);
    await flush();
    expect(uncovered(end23 - 1)).toBe(true);
    expect(uncovered(end23)).toBe(true);
    // Nothing past where it reached.
    expect(uncovered(end23 + 1)).toBe(false);
  });

  it('covers the page; ‹ shows the next word, ‹‹ the whole ayah', async () => {
    await startTake('recite');
    fireEvent.press(screen.getByTestId('recite-eye'));
    expect(screen.getByTestId('recite-eye-group')).toBeTruthy();
    expect(screen.getByTestId('hidden-page-379')).toBeTruthy();
    // What shows is the page's own ink through the covers' openings: the covers' total width shrinks as words show.
    const drawn = () => -screen.queryAllByTestId('hidden-cover').reduce((n, c) => n + (flatStyle(c).width as number), 0);
    // How much of the page's lines still shows a rule (a word shown takes its stretch of rule).
    const rules = () => screen.queryAllByTestId('hidden-guide').reduce((n, r) => n + (flatStyle(r).width as number), 0);
    const [before, rulesBefore] = [drawn(), rules()];
    fireEvent.press(screen.getByTestId('recite-whole-ayah'));
    expect(drawn()).toBeGreaterThan(before);
    expect(rules()).toBeLessThan(rulesBefore);
    fireEvent.press(screen.getByTestId('recite-next-word'));
    // The checker is told (contract draft 5): a shown word counts as helped, never as a mistake for being shown.
    const [from, to] = words.verseRange(27, 23);
    expect(mockLive.sent).toEqual([
      { type: 'hint', w: from, what: 'ayah' },
      { type: 'hint', w: to, what: 'word' },
    ]);
    fireEvent.press(screen.getByTestId('recite-eye'));
    expect(screen.queryByTestId('hidden-page-379')).toBeNull();
  });

  it('no band on any line: nothing but the covers before the start is found, the words recited after (Majd, Nov 15 2026)', async () => {
    // Majd: "there shouldn't be an always there highlight at the top when the verses are hidden".
    await startTake('recite', null);
    fireEvent.press(screen.getByTestId('recite-eye'));
    expect(screen.getByTestId('hidden-page-379')).toBeTruthy();
    const coveredWidth = screen.getAllByTestId('hidden-cover').reduce((n, c) => n + (flatStyle(c).width as number), 0);
    expect(screen.queryAllByTestId('hidden-band')).toHaveLength(0);
    expect(screen.queryAllByTestId('live-ayah-band')).toHaveLength(0);
    expect(screen.queryByTestId('live-word-box')).toBeNull();
    // Found: the words recited show in place, and still no band.
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'at', w: A23 + 3 });
    const width = (cs: ReturnType<typeof screen.getAllByTestId>) => cs.reduce((n, c) => n + (flatStyle(c).width as number), 0);
    expect(width(screen.getAllByTestId('hidden-cover'))).toBeLessThan(coveredWidth);
    expect(screen.queryAllByTestId('hidden-band')).toHaveLength(0);
  });

  it('nor with no take: the eye alone covers the page with no band', async () => {
    await open();
    fireEvent.press(screen.getByTestId('reader-eye'));
    expect(screen.getByTestId('hidden-page-379')).toBeTruthy();
    expect(screen.queryAllByTestId('hidden-band')).toHaveLength(0);
  });

  it('a tap on a hidden page shows nothing: the pager gets no verse tap, so it brings the controls (Majd, Nov 14 2026)', async () => {
    await open();
    fireEvent.press(screen.getByTestId('reader-eye'));
    expect(screen.getByTestId('hidden-page-379')).toBeTruthy();
    expect(mockPager.onTapVerse).toBeUndefined();
  });

  it('nor during a take: only ‹, ‹‹ and the recitation itself show words', async () => {
    await startTake('recite');
    fireEvent.press(screen.getByTestId('recite-eye'));
    expect(screen.getByTestId('hidden-page-379')).toBeTruthy();
    expect(mockPager.onTapVerse).toBeUndefined();
  });
});

describe('no word shows before it is said (Majd, Nov 21 2026)', () => {
  it('[RECITE-6] a hidden page and its bar hold back the word being said until it is decided, the next word begins, or it has been said for its length', async () => {
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-eye'));
    // The reciter is on An-Naml 23's third word: nothing decided yet, so it stays covered, and the bar doesn't name it.
    await event({ type: 'at', w: A23 + 2 });
    await event({ type: 'said', upTo: A23 + 1 });
    // What the bar says (its words as VoiceOver reads them); the page's covers follow the same word (liveInfo).
    const barSays = () => screen.getByTestId('recite-middle').props.accessibilityLabel as string;
    expect(barSays()).not.toContain(words.uthmani(A23 + 2));
    // Where they are: the newest shown word in the following ink, and nothing at all on the word being said, still hidden
    // (Majd's Dev take, Nov 22 2026: the marked next word gave it away).
    expect(screen.queryByTestId('live-cover-current')).toBeNull();
    expect(screen.getByTestId('live-follow-ink')).toBeTruthy();
    // The next word begins: the third shows.
    await event({ type: 'at', w: A23 + 3 });
    expect(barSays()).toContain(words.uthmani(A23 + 2));
    expect(barSays()).not.toContain(words.uthmani(A23 + 3));
    // Decided in full (said), it shows though the cursor hasn't moved on.
    await event({ type: 'said', upTo: A23 + 3 });
    expect(barSays()).toContain(words.uthmani(A23 + 3));
    // Under the cursor about as long as it takes to say (Majd, Nov 22 2026: "under one second max"), it shows too.
    await event({ type: 'at', w: A23 + 4 });
    expect(barSays()).not.toContain(words.uthmani(A23 + 4));
    await act(async () => {
      await new Promise((r) => setTimeout(r, revealDelay(wordLetters(words.uthmani(A23 + 4)), null) + 100));
    });
    expect(barSays()).toContain(words.uthmani(A23 + 4));
    expect(screen.queryByTestId('live-cover-current')).toBeNull();
  });
});

describe('[RECITE-51] Show each word as you reach it (Settings → Testing, Revisely Dev)', () => {
  const barSays = () => screen.getByTestId('recite-middle').props.accessibilityLabel as string;

  it('[RECITE-51] on: a hidden page shows the word the place is on at once, never one ahead, and it stays shown', async () => {
    await startTake('check');
    setReciteCheckSettings('u1', { wordAtPlace: true });
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'at', w: A23 + 2 });
    // At once: no next word, no `said`, no wait.
    expect(barSays()).toContain(words.uthmani(A23 + 2));
    expect(barSays()).not.toContain(words.uthmani(A23 + 3));
    await event({ type: 'at', w: A23 + 3 });
    expect(barSays()).toContain(words.uthmani(A23 + 3));
    // Going back a word shows nothing new and hides nothing.
    await event({ type: 'at', w: A23 + 2 });
    expect(barSays()).toContain(words.uthmani(A23 + 2));
    expect(screen.queryByTestId('live-cover-current')).toBeNull();
  });

  it('[RECITE-51] off (the default), or outside Revisely Dev, the word being said waits as RECITE-6 says', async () => {
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'at', w: A23 + 2 });
    expect(barSays()).not.toContain(words.uthmani(A23 + 2));
    mockState.dev = false;
    setReciteCheckSettings('u1', { wordAtPlace: true });
    await event({ type: 'at', w: A23 + 3 });
    expect(barSays()).not.toContain(words.uthmani(A23 + 3));
  });
});

describe('a take draws the pages again only when what they show changes (Majd, Dec 9 2026, on build 34: "super slow")', () => {
  // The real pager draws every page it holds (up to 5) again when one of these changes, and the phone's engine sends a score
  // about twice a second: keyed on the whole live state, each score drew them all again.
  const same = (before: Record<string, unknown> | undefined) => Object.keys(before ?? {}).filter((k) => before?.[k] !== mockPager.drawn?.[k]);

  it('a score changes nothing the pages draw, on a hidden page or a shown one', async () => {
    await startTake('check');
    await event({ type: 'at', w: A23 + 2 });
    let before = { ...mockPager.drawn };
    await event({ type: 'score', score: { reached: 3, mistakes: 0, tajweed: 0, unclear: 0, accuracy: 1 } });
    expect(same(before)).toEqual([]);
    fireEvent.press(screen.getByTestId('recite-eye'));
    before = { ...mockPager.drawn };
    await event({ type: 'score', score: { reached: 4, mistakes: 0, tajweed: 0, unclear: 0, accuracy: 1 } });
    expect(same(before)).toEqual([]);
    // The reciter moving on does: the hidden page shows the word before.
    await event({ type: 'at', w: A23 + 3 });
    expect(same(before)).toContain('pageOverlay');
  });
});

describe('[RECITE-42] a bloom goes once it has bloomed, the reciter’s place still or not (Majd’s Dev take, Dec 11 2026)', () => {
  it('[RECITE-42] the pages are drawn again when a bloom ends, with nothing else changing: it never stays on the page', async () => {
    const { BLOOM_MS } = jest.requireActual('../../../lib/reciteLive/bloom');
    await startTake('check');
    await event({ type: 'at', w: A23 + 3 });
    await event({ type: 'mark', mark: { id: 'b1', w: A23 + 1, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'x', heardExact: false } });
    await flush();
    expect(screen.getByTestId('mark-bloom-word')).toBeTruthy();
    const during = mockPager.extraData;
    // The place stays where it is (no `at`, no `said`): the pager, which draws its pages again only when its key changes,
    // must still be told the bloom has gone (it stayed as a glowing pill on his hidden page).
    await settle(() => expect(screen.queryByTestId('mark-bloom-word')).toBeNull(), BLOOM_MS + 5000);
    expect(mockPager.extraData).not.toBe(during);
  }, 20000);
});

describe('the guess before the lock (contract draft 11, protocol 9; Majd: the cursor within 2 s of the first word)', () => {
  const begin = async (protocol: number) => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'ready', take: 't1', protocol });
  };

  it('[RECITE-1] the start frame asks for guesses; a guess shows as the cursor on the page shown, Listening… stays, and the lock takes over', async () => {
    await begin(9);
    expect(mockLive.start).toMatchObject({ guess: true });
    expect(screen.queryAllByTestId('live-ayah-band')).toHaveLength(0);
    await event({ type: 'guess', w: A23 + 2 } as LiveEvent);
    // The cursor on a shown page: the band behind its ayah and the box on its word (RECITE-19).
    expect(screen.queryAllByTestId('live-ayah-band').length).toBeGreaterThan(0);
    expect(screen.getByTestId('live-word-box')).toBeTruthy();
    expect(screen.getByTestId('recite-status').props.children).toBe('Listening…');
    // Sure now, somewhere else: the cursor jumps there; a guess after the lock is ignored.
    await event({ type: 'locked', w: A23 + 5, s: 27, a: 23 });
    await event({ type: 'guess', w: A23 + 1 } as LiveEvent);
    expect(screen.queryAllByTestId('live-ayah-band').length).toBeGreaterThan(0);
    // The word it locked on has only begun: the bar names it once the next one starts (RECITE-28).
    expect(screen.getByTestId('recite-status').props.children).toBe('Listening…');
    await event({ type: 'at', w: A23 + 6 });
    expect(screen.queryByTestId('recite-status')).toBeNull();
  });

  it('[RECITE-1] a hidden page shows nothing for a guess; shown again, the page draws it', async () => {
    await begin(9);
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'guess', w: A23 + 2 } as LiveEvent);
    expect(screen.queryByTestId('live-word-box')).toBeNull();
    expect(screen.queryAllByTestId('live-ayah-band')).toHaveLength(0);
    expect(screen.queryByTestId('live-cover-current')).toBeNull();
    fireEvent.press(screen.getByTestId('recite-eye'));
    expect(screen.queryAllByTestId('live-ayah-band').length).toBeGreaterThan(0);
  });

  it('a checker before protocol 9: its guesses are ignored', async () => {
    await begin(8);
    await event({ type: 'guess', w: A23 + 2 } as LiveEvent);
    expect(screen.queryAllByTestId('live-ayah-band')).toHaveLength(0);
    expect(screen.queryByTestId('live-word-box')).toBeNull();
  });
});

describe('Check: a mark’s card, the summary, and Check’s page', () => {
  const tapWord = (w: number) => {
    const { wordBox } = require('../../../lib/reciteLive/geometry');
    const b = wordBox(words, w);
    return act(async () => {
      mockPager.onTapPoint?.(379, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (r: { x0: number; y0: number; x1: number; y1: number }) => ({
        x: r.x0,
        y: r.y0 + 100,
        width: r.x1 - r.x0,
        height: r.y1 - r.y0,
      }));
    });
  };

  // A card opened from a summary asks the word's element where it is (RECITE-37): the page says.
  beforeEach(() => mockNative.measureInWindow.mockImplementation((cb: (x: number, y: number, w: number, h: number) => void) => cb(120, 300, 60, 40)));
  afterEach(() => {
    mockNative.measureInWindow.mockReset();
    setMarkCardLineForTests(undefined);
  });

  it('[RECITE-37] tapping a marked word opens its card: the line from the page, Heard and Should be', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'likely', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await event({ type: 'mark', mark: { id: 'n', w: UTIYAT, ayah: [27, 23], kind: 'tajweed', rule: 'qalqalah', sure: 'clear' } });
    await tapWord(UTIYAT);
    const card = within(screen.getByTestId('mark-card'));
    // Both marks under the one line of the page, each with its own name and Not a mistake; what was heard on its colour.
    expect(card.getAllByTestId(/^mark-line(-words)?$/)).toHaveLength(1);
    expect(card.getByText('Wrong word')).toBeTruthy();
    expect(card.getByText('Should be')).toBeTruthy();
    expect(card.queryByText('As heard')).toBeNull();
    expect(card.getAllByTestId('mark-card-dismiss')).toHaveLength(2);
    expect(flatStyle(card.getAllByTestId('mark-side')[0]).backgroundColor).toBe(paletteV2(false, 'indigo').markWord);
    fireEvent.press(card.getAllByTestId('mark-card-dismiss')[0]);
    expect(mockLive.sent).toContainEqual({ type: 'dismiss', id: 'a' });
  });

  it('tapping a marked word opens its card: Expected and As heard; Not a mistake takes it off and tells the checker', async () => {
    // Today's card: the store app's, until RECITE-37 is released.
    setMarkCardLineForTests(false);
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'likely', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await event({ type: 'mark', mark: { id: 'n', w: UTIYAT, ayah: [27, 23], kind: 'tajweed', rule: 'qalqalah', sure: 'clear' } });
    await tapWord(UTIYAT);
    expect(screen.getByTestId('mark-card')).toBeTruthy();
    expect(screen.getByText('Wrong word')).toBeTruthy();
    expect(screen.getByText('As heard')).toBeTruthy();
    // Highlights, as on the page (Majd, Nov 15 2026): a flat swatch by each kind's name, what was recited on its colour,
    // what was expected on quiet grey; no red or green text.
    const p = paletteV2(false, 'indigo');
    const style = (id: string) => flatStyle(screen.getAllByTestId(id)[0]);
    expect(style('mark-card-swatch-word').backgroundColor).toBe(p.markWord);
    expect(style('mark-card-swatch-tajweed').backgroundColor).toBe(p.markTajweed);
    expect(style('mark-card-recited').backgroundColor).toBe(p.markWord);
    expect(style('mark-card-expected').backgroundColor).toBe(p.highlight);
    expect(style('mark-card-expected').color).toBeUndefined();
    // Both marks on the word, each with its own Not a mistake.
    expect(screen.getByTestId('mark-card-tajweed')).toBeTruthy();
    // Similar phrases: An-Naml 16 reads almost the same.
    expect(screen.getByTestId('mark-card-similar')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByTestId('mark-card-hear')));
    expect(playerUris()).toEqual([expect.stringMatching(/^https:\/\/everyayah\.com\/data\/.+\/027023\.mp3$/)]);
    fireEvent.press(screen.getAllByTestId('mark-card-dismiss')[0]);
    expect(mockLive.sent).toContainEqual({ type: 'dismiss', id: 'a' });
    expect(screen.queryByTestId('live-mark-word')).toBeNull();
  });

  describe('“Not a mistake” can be undone (Majd, Nov 15 2026)', () => {
    const sendLabel = () => jest.requireMock('../../../lib/reciteCheck/service').sendLabel as jest.Mock;
    const wrongMark = { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false };

    it('during the take: Undo on the toast puts it back, and the checker is told both (dismiss, then undismiss)', async () => {
      await startTake('check');
      await event({ type: 'mark', mark: wrongMark as never });
      await tapWord(UTIYAT);
      fireEvent.press(screen.getByTestId('mark-card-dismiss'));
      expect(screen.queryByTestId('live-mark-word')).toBeNull();
      expect(screen.getByText('Removed').props.accessibilityLabel).toBe('Marked not a mistake');
      // [RECITE-25] In the take's bar, in the words' place, Stop still there: never a note over the page's last lines.
      expect(screen.queryByTestId('undo-toast')).toBeNull();
      expect(within(screen.getByTestId('recite-bar')).getByTestId('recite-undo')).toBeTruthy();
      expect(within(screen.getByTestId('recite-bar')).getByTestId('recite-stop')).toBeTruthy();
      fireEvent.press(screen.getByTestId('recite-undo'));
      expect(screen.getByTestId('live-mark-word')).toBeTruthy();
      expect(screen.queryByTestId('recite-undo')).toBeNull();
      expect(mockLive.sent).toEqual(expect.arrayContaining([{ type: 'dismiss', id: 'a' }, { type: 'undismiss', id: 'a' }]));
      const types = (mockLive.sent as { type: string }[]).map((f) => f.type);
      expect(types.indexOf('dismiss')).toBeLessThan(types.indexOf('undismiss'));
      expect(sendLabel()).not.toHaveBeenCalled();
    });

    it('[RECITE-4] Stop sends the take’s counts with its end (Recite due diligence row 2): numbers only, no words or ids', async () => {
      await startTake('check');
      await event({ type: 'mark', mark: wrongMark as never });
      await tapWord(UTIYAT);
      fireEvent.press(screen.getByTestId('mark-card-dismiss'));
      fireEvent.press(screen.getByTestId('recite-undo'));
      fireEvent.press(screen.getByTestId('recite-eye'));
      fireEvent.press(screen.getByTestId('recite-next-word'));
      fireEvent.press(screen.getByTestId('recite-stop'));
      await flush();
      const end = (mockLive.sent as { type: string; counts?: unknown }[]).find((f) => f.type === 'end');
      expect(end?.counts).toEqual({ shown: 1, notMistake: 1, putBack: 1, peeks: 1, resumes: 0 });
    });

    it('after the final answer: the label goes over HTTP (the connection has gone), Undo too', async () => {
      await startTake('check');
      fireEvent.press(screen.getByTestId('recite-stop'));
      await event({
        type: 'done',
        result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [wrongMark], score: { reached: 11, mistakes: 1, tajweed: 0, accuracy: 0.9 } } as never,
      });
      await openResult();
      // From the summary to the word's card: Not a mistake there.
      fireEvent.press(screen.getByTestId('take-summary-finding-word'));
      // It opens by its word, once the page says where that is (a frame or more).
      await settle(() => screen.getByTestId('mark-card-dismiss'));
      fireEvent.press(screen.getByTestId('mark-card-dismiss'));
      expect(sendLabel()).toHaveBeenCalledWith('dismiss', 't1', 'a', expect.any(Number));
      expect(mockLive.sent).not.toContainEqual({ type: 'dismiss', id: 'a' });
      fireEvent.press(screen.getByTestId('recite-undo'));
      expect(sendLabel()).toHaveBeenLastCalledWith('undismiss', 't1', 'a', expect.any(Number));
    });

    it('taken off during the take: the summary lists it under “1 marked not a mistake”, with Put back', async () => {
      await startTake('check');
      await event({ type: 'mark', mark: wrongMark as never });
      await tapWord(UTIYAT);
      fireEvent.press(screen.getByTestId('mark-card-dismiss'));
      fireEvent.press(screen.getByTestId('recite-stop'));
      await event({
        type: 'done',
        result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [wrongMark], score: { reached: 11, mistakes: 0, tajweed: 0, accuracy: 1 } } as never,
      });
      await openResult();
      expect(screen.queryByTestId('take-summary-finding-word')).toBeNull();
      expect(screen.getByText('1 marked not a mistake')).toBeTruthy();
      fireEvent.press(screen.getByTestId('take-summary-removed-toggle'));
      fireEvent.press(screen.getByTestId('take-summary-put-back'));
      // Back among the findings, counted again, and the checker takes the label back.
      expect(screen.getByTestId('take-summary-finding-word')).toBeTruthy();
      expect(screen.queryByTestId('take-summary-removed')).toBeNull();
      expect(screen.getByLabelText(/Score .*, 1 mistake$/)).toBeTruthy();
      expect(sendLabel()).toHaveBeenLastCalledWith('undismiss', 't1', 'a', expect.any(Number));
    });

    it('with a screen reader: Not a mistake after the take is said, and so is Put back; nothing is said while the mic is on', async () => {
      const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
      // During the take: the microphone would record it.
      await startTake('check');
      await event({ type: 'mark', mark: wrongMark as never });
      await tapWord(UTIYAT);
      fireEvent.press(screen.getByTestId('mark-card-dismiss'));
      expect(spoken.mock.calls.map((c) => c[0])).not.toContain('Marked not a mistake. Undo is at the bottom of the screen.');
      fireEvent.press(screen.getByTestId('recite-stop'));
      await event({
        type: 'done',
        result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [wrongMark], score: { reached: 11, mistakes: 0, tajweed: 0, accuracy: 1 } } as never,
      });
      await openResult();
      fireEvent.press(screen.getByTestId('take-summary-removed-toggle'));
      fireEvent.press(screen.getByTestId('take-summary-put-back'));
      expect(spoken).toHaveBeenCalledWith('Wrong word put back', { queue: true });
      // After the take, from the summary to the card: said at once.
      fireEvent.press(screen.getByTestId('take-summary-finding-word'));
      // It opens by its word, once the page says where that is (a frame or more).
      await settle(() => screen.getByTestId('mark-card-dismiss'));
      fireEvent.press(screen.getByTestId('mark-card-dismiss'));
      expect(spoken).toHaveBeenCalledWith('Marked not a mistake. Undo is at the bottom of the screen.', { queue: true });
    });
  });

  it('the bar says each word’s mark in words, not by colour alone', async () => {
    await startTake('check');
    await event({ type: 'said', upTo: UTIYAT });
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await event({ type: 'at', w: UTIYAT + 1 });
    expect(screen.getByTestId('recite-middle').props.accessibilityLabel).toContain('وَأُوهِيَتْ, wrong word,');
  });

  it.each([
    ['today’s card', false],
    ['[RECITE-37] the card with the page’s line', true],
  ])('a “not clear” haraka’s card: Not clear, say it more clearly; what was expected, not a guess at what was heard (%s)', async (_, line) => {
    setMarkCardLineForTests(line);
    await startTake('check');
    await event({
      type: 'mark',
      mark: { id: 'h', w: UTIYAT, ayah: [27, 23], kind: 'harakat', sure: 'likely', slip: { expected: 'ُ', heard: 'َ' }, heard: 'وَأَوتِيَتْ', heardExact: true },
    });
    // Not counted: the score stays at 100%.
    expect(screen.getByTestId('recite-score')).toHaveTextContent('100%');
    await tapWord(UTIYAT);
    expect(screen.getByText('Not clear')).toBeTruthy();
    expect(screen.getByTestId('mark-card-slip').props.children).toBe('Say it more clearly. Not counted in the score.');
    // The page's words around it, whichever the card; and nothing of what was heard.
    expect(screen.getByTestId('mark-card-expected')).toBeTruthy();
    expect(screen.queryAllByText('Expected')).toHaveLength(line ? 0 : 1);
    for (const heard of ['Recited', 'As heard', 'Heard', 'By its sound']) expect(screen.queryByText(heard)).toBeNull();
  });

  describe('Hear it during a take (Majd, Nov 15 2026: it ended the take, and Husary played on past it)', () => {
    // Any touch outside the card closes it (the bar is hidden from VoiceOver while it's open: accessibilityViewIsModal).
    const closeCard = () => act(async () => fireEvent(screen.getByTestId('mark-card-backdrop'), 'responderGrant'));
    const openCard = async () => {
      await startTake('check');
      await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false } });
      await tapWord(UTIYAT);
    };

    it('pauses the take, never ends it, and plays on the card’s own player, not the app’s recitation', async () => {
      const recitation = jest.spyOn(require('../../../lib/recitation').getRecitation(), 'play');
      await openCard();
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-hear')));
      expect(recitation).not.toHaveBeenCalled();
      expect(playerUris()).toEqual([expect.stringMatching(/\/027023\.mp3$/)]);
      expect(mockLive.sent).not.toContainEqual(expect.objectContaining({ type: 'end' }));
      await closeCard();
      expect(screen.getByTestId('recite-status').props.children).toBe('Paused');
      expect(screen.getByTestId('recite-resume')).toBeTruthy();
      recitation.mockRestore();
    });

    it('Resume carries on the same take: the microphone again, its audio to the same connection, no new take', async () => {
      const { startMicStream } = jest.requireMock('../../../lib/recite/micSource');
      await openCard();
      const start = mockLive.start;
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-hear')));
      const before = mockLive.audio;
      await closeCard();
      await act(async () => fireEvent.press(screen.getByTestId('recite-resume')));
      expect(startMicStream).toHaveBeenCalledTimes(2);
      expect(mockLive.start).toBe(start);
      await act(async () => mockMic!.onAudio(new Int16Array(16000)));
      expect(mockLive.audio).toBe(before + 16000);
      expect(screen.getByTestId('recite-pause')).toBeTruthy();
    });

    it('the ayah stops when the card closes', async () => {
      await openCard();
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-hear')));
      const player = lastPlayer();
      expect(player.play).toHaveBeenCalled();
      await closeCard();
      expect(player.remove).toHaveBeenCalled();
    });

    it('and when the reader is left', async () => {
      await openCard();
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-hear')));
      const player = lastPlayer();
      screen.unmount();
      expect(player.remove).toHaveBeenCalled();
    });

  });

  describe('Your recitation (Majd, Nov 15 2026: Tarteel plays what you said and the reference)', () => {
    const closeCard = () => act(async () => fireEvent(screen.getByTestId('mark-card-backdrop'), 'responderGrant'));

    it('[RECITE-36] Hear it plays the phrase Your recitation plays: Al-Husary’s file from where it starts; closing the card stops it', async () => {
      const { setWordTimesForTests } = jest.requireActual('../../../lib/reciteLive/wordTimes');
      const { endsPhrase, phraseWords } = jest.requireActual('../../../lib/reciteLive/phrase');
      const { hearPart } = jest.requireActual('../../../lib/reciteLive/wordTimes');
      // An ayah of the page with a pause mark inside, long enough not to play whole. Its last phrase here is two words, so
      // Hear it has one more of the ayah before them (RECITE-36: three at least).
      const ayah = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35].find((a) => {
        const [a0, a1] = words.verseRange(27, a);
        return a0 >= words.pageRange(379)[0] && a1 <= words.pageRange(379)[1] && phraseWords(words, a1 - 1)[0] > a0;
      })!;
      expect(ayah).toBeDefined();
      const [a0, a1] = words.verseRange(27, ayah);
      const [first] = phraseWords(words, a1 - 1);
      // Every word half a second, and a second's stop after each pause mark.
      const bytes: number[] = [];
      for (let w = a0; w < a1; w++) {
        const stop = w > a0 && endsPhrase(w - 1) ? 50 : 0;
        bytes.push(stop, 25);
      }
      const lines: string[] = Array(6236).fill('');
      lines[words.verseIndex(27, ayah)] = bytes.map((b: number) => b.toString(16).padStart(2, '0')).join('');
      setWordTimesForTests(lines.join('\n'));
      const { createAudioPlayer } = jest.requireMock('expo-audio');
      const p = { isLoaded: true, currentTime: 0, play: jest.fn(), pause: jest.fn(), remove: jest.fn(), addListener: jest.fn(() => ({ remove: jest.fn() })), seekTo: jest.fn(async (t: number) => void (p.currentTime = t)) };
      try {
        await startTake('check');
        await event({ type: 'mark', mark: { id: 'p', w: first + 1, ayah: [27, ayah], kind: 'word', sure: 'clear', heard: 'كَذَا', heardExact: false } });
        await flush();
        await tapWord(first + 1);
        createAudioPlayer.mockImplementationOnce(() => p);
        await act(async () => fireEvent.press(screen.getByTestId('mark-card-hear')));
        await settle(() => expect(p.play).toHaveBeenCalled());
        expect(createAudioPlayer.mock.calls.at(-1)[0].uri).toMatch(new RegExp(`Husary_64kbps/027${String(ayah).padStart(3, '0')}\\.mp3$`));
        // What the card plays is what the rule says for these words, a fade's length (0.1 s) before it, and not the whole ayah.
        const part = hearPart(words, 'husary:murattal', first, a1 - 1, first + 1);
        expect(part.from).toBeGreaterThan(0);
        expect(p.seekTo.mock.calls[0][0]).toBeCloseTo(part.from! - 0.1, 2);
        // The account's own voice here: nothing to name.
        expect(screen.getByTestId('mark-card-hear').props.accessibilityLabel).toBe('Hear it');
        await closeCard();
        expect(p.remove).toHaveBeenCalled();
        // Another voice on the account: the button says whose it plays, on the live card (the past one: reciteMemoryPage's scenario).
        const voice = jest.spyOn(jest.requireActual('../../../lib/recitation').getRecitation(), 'getVoice').mockReturnValue('alafasy:murattal');
        try {
          await tapWord(first + 1);
          expect(screen.getByTestId('mark-card-hear').props.accessibilityLabel).toBe('Hear it · Al-Husary');
          await closeCard();
        } finally {
          voice.mockRestore();
        }
      } finally {
        setWordTimesForTests(null);
      }
    });

    it('the card plays your own voice at the mark, a little before and after; a take still listening pauses first', async () => {
      await startTake('check');
      await event({
        type: 'mark',
        mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false, t: [8.1, 8.5] },
      });
      await tapWord(UTIYAT);
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-yours')));
      expect(mockLive.clips).toEqual([[expect.closeTo(7.5, 5), expect.closeTo(8.9, 5)]]);
      const { writeClip } = jest.requireMock('../../../lib/reciteLive/clipFile');
      expect((writeClip as jest.Mock).mock.calls[0][0]).toHaveLength(Math.round(1.4 * 16000));
      expect(playerUris().at(-1)).toBe('file:///cache/recite-your-recitation.wav');
      expect(mockLive.sent).not.toContainEqual(expect.objectContaining({ type: 'end' }));
      await closeCard();
      expect(screen.getByTestId('recite-resume')).toBeTruthy();
    });

    it('after the take too, from its summary', async () => {
      await startTake('check');
      const mark = { id: 'a', w: UTIYAT, ayah: [27, 23] as [number, number], kind: 'word' as const, sure: 'clear' as const, t: [8.1, 8.5] as [number, number] };
      await event({ type: 'mark', mark });
      fireEvent.press(screen.getByTestId('recite-stop'));
      await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, start: A23, secs: 12, marks: [mark], score: null } });
      await openResult();
      await act(async () => mockLive.onClose?.());
      fireEvent.press(screen.getByTestId('take-summary-finding-word'));
      // It opens by its word, once the page says where that is (a frame or more).
      await settle(() => screen.getByTestId('mark-card-dismiss'));
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-yours')));
      expect(mockLive.clips).toHaveLength(1);
      expect(playerUris().at(-1)).toBe('file:///cache/recite-your-recitation.wav');
    });

    it('a mark with no time of its own (a skipped word): around when the cursor reached the word before', async () => {
      await startTake('check');
      await event({ type: 'at', w: UTIYAT - 1, t: 6 } as LiveEvent);
      await event({ type: 'mark', mark: { id: 's', w: UTIYAT, ayah: [27, 23], kind: 'skipped', sure: 'clear' } });
      await tapWord(UTIYAT);
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-yours')));
      expect(mockLive.clips).toEqual([[expect.closeTo(4.8, 5), expect.closeTo(7.2, 5)]]);
    });

    it('[RECITE-18] plays the phrase the mistake is in: a short ayah whole, from its first word to the next ayah’s', async () => {
      mockWordsLoaded.on = true;
      await startTake('check');
      await act(async () => mockMic!.onAudio(new Int16Array(16000 * 14)));
      // 27:23 (11 words) and 27:24's first word, a word every 0.7 s from 2 s.
      const [a0, a1] = words.verseRange(27, 23);
      const at = (w: number) => 2 + (w - a0) * 0.7;
      for (let w = a0; w <= a1; w++) await event({ type: 'at', w, t: at(w) } as LiveEvent);
      await event({
        type: 'mark',
        mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false, t: [at(UTIYAT) - 0.3, at(UTIYAT) + 0.2] },
      });
      await tapWord(UTIYAT);
      await act(async () => fireEvent.press(screen.getByTestId('mark-card-yours')));
      // From 0.75 s before the cursor reached its first word (it does about 0.45 s after the word starts) to 27:24's.
      expect(mockLive.clips).toEqual([[expect.closeTo(at(a0) - 0.75, 5), expect.closeTo(at(a1) + 0.05, 5)]]);
    });

    it('no button when the moment isn’t known', async () => {
      await startTake('check');
      await event({ type: 'mark', mark: { id: 's', w: UTIYAT + 3, ayah: [27, 23], kind: 'skipped', sure: 'clear' } });
      await tapWord(UTIYAT + 3);
      expect(screen.getByTestId('mark-card')).toBeTruthy();
      expect(screen.queryByTestId('mark-card-yours')).toBeNull();
    });
  });

  describe('Pause and Resume on the bar', () => {
    it('Pause turns the microphone off and keeps the take; Stop while paused still ends it, and keeps its recording', async () => {
      await startTake('check');
      const mic = (await jest.requireMock('../../../lib/recite/micSource').startMicStream.mock.results[0].value) as { stop: jest.Mock };
      await act(async () => fireEvent.press(screen.getByTestId('recite-pause')));
      expect(mic.stop).toHaveBeenCalled();
      expect(mockLive.sent).not.toContainEqual(expect.objectContaining({ type: 'end' }));
      expect(screen.getByTestId('recite-status').props.children).toBe('Paused');
      expect(screen.queryByTestId('recite-recording')).toBeNull();
      fireEvent.press(screen.getByTestId('recite-stop'));
      await flush();
      expect(mockLive.sent).toContainEqual(expect.objectContaining({ type: 'end' }));
      expect(mockTake.finished).toBe(1);
    });

    it('leaving the app while paused ends the take, as it does while reciting', async () => {
      await startTake('recite');
      await act(async () => fireEvent.press(screen.getByTestId('recite-pause')));
      await toBackground();
      expect(mockLive.sent).toContainEqual(expect.objectContaining({ type: 'end' }));
    });
  });

  it('tapping where there is no mark leaves the page to its own tap', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'likely' } });
    let taken = true;
    await act(async () => {
      taken = mockPager.onTapPoint?.(379, 1000, 1500, () => ({ x: 0, y: 0, width: 1, height: 1 })) ?? false;
    });
    expect(taken).toBe(false);
    expect(screen.queryByTestId('mark-card')).toBeNull();
  });

  it('Similar phrases opens the sheet with An-Naml 16', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'likely' } });
    await tapWord(UTIYAT);
    fireEvent.press(screen.getByTestId('mark-card-similar'));
    expect(screen.getByTestId('similar-sheet')).toBeTruthy();
    expect(screen.getByTestId('similar-27-16')).toBeTruthy();
    // A tap opens it over this reader, highlighted (READ-2).
    mockNavigation.push.mockClear();
    fireEvent.press(screen.getByTestId('similar-27-16'));
    await flush();
    expect(mockNavigation.push).toHaveBeenCalledWith('QuranReader', expect.objectContaining({ highlight: { sura: 27, ayah: 16 } }));
  });

  it('the final answer brings the summary: the score, the passage, each finding', async () => {
    await startTake('check');
    const mark = { id: 'a', w: UTIYAT, ayah: [27, 23] as [number, number], kind: 'word' as const, sure: 'likely' as const, heard: 'وَأُوهِيَتْ', heardExact: false };
    await event({ type: 'mark', mark });
    fireEvent.press(screen.getByTestId('recite-stop'));
    // As the checker answers since Nov 14 2026: `done` at once, without `kept` (a `kept` event follows the hang-up).
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [mark], score: null } });
    await openResult();
    expect(screen.getByTestId('take-summary')).toBeTruthy();
    expect(screen.getByTestId('take-summary-finding-word')).toBeTruthy();
    // No line about test data or Premium under it (Majd, Nov 21 2026; RECITE-17).
    expect(screen.queryByText('Kept as test data. Software checks it; nobody listens.')).toBeNull();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    expect(screen.getByTestId('recite-close')).toBeTruthy();
  });

  it('a slip into a similar ayah: the summary says where it went, and a tap opens that ayah, highlighted', async () => {
    await startTake('check');
    const into = { w: words.verseFirstWord(27, 16), ayah: [27, 16] as [number, number] };
    const mark = { id: 'a', w: UTIYAT, ayah: [27, 23] as [number, number], kind: 'word' as const, sure: 'clear' as const, into };
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [mark], score: null } });
    await openResult();
    const row = screen.getByTestId('take-summary-into');
    mockNavigation.push.mockClear();
    fireEvent.press(row);
    await flush();
    const page = words.pageOf(into.w);
    // In a reader of its own over this one, so Back comes back to this page (READ-2).
    expect(mockNavigation.push).toHaveBeenCalledWith('QuranReader', { pageNumber: page, highlight: { sura: 27, ayah: 16 }, showTake: undefined });
    expect(mockPager.scrolled).not.toContain(page);
  });

  it('the summary names what was recited, not the passage’s end (the checker’s `to` is the end of the surah)', async () => {
    await startTake('recite');
    await event({ type: 'at', w: A23 + 3 });
    await event({ type: 'said', upTo: A23 + 12 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    // As the checker answers a take with no end ayah: from the start to the end of An-Naml, exclusive.
    const [, end] = words.verseRange(27, 93);
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: end, secs: 12, marks: [], score: null } });
    await openResult();
    const passage = String(screen.getByTestId('take-summary-passage').props.children);
    expect(passage).toMatch(/^An.Naml,\s3rd\spage\s·\sstart\s·\s/);
    expect(passage).not.toMatch(/Qasas/);
  });

  it('[SHEET-1] See your mistakes: the Premium page waits for the summary to go, so iOS never refuses it (Majd’s Dev freeze, Nov 15 2026)', async () => {
    // Majd: "i ended the session then the pop up came up and i clicked see your mistakes and now the screen froze".
    // The Premium page opened while the summary was still closing: iOS presents one modal at a time, refused it, and
    // its invisible host took every touch. React Native's jest Modal never reports a dismissal, so the summary goes
    // by the fallback (v2/Sheet), about a second after its closing.
    mockPremium.has = false;
    await startTake('recite');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    expect(screen.getByTestId('take-summary')).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-check'));
    await flush();
    expect(screen.queryByTestId('check-intro')).toBeNull();
    await settle(() => expect(screen.getByTestId('check-intro')).toBeTruthy());
    expect(screen.queryByTestId('take-summary')).toBeNull();
  });

  it('Keep as test data off: the summary doesn’t say the take was kept', async () => {
    setReciteCheckSettings('u1', { keep: false });
    await startTake('recite');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null } });
    await openResult();
    expect(screen.getByTestId('take-summary')).toBeTruthy();
    expect(screen.queryByText('Kept as test data. Software checks it; nobody listens.')).toBeNull();
    expect(mockLive.start?.keep).toBe(false);
  });

  it.each(['check_locked', 'premium_required'] as const)(
    'the checker’s Premium gate refuses (%s): the Premium page opens and the take goes',
    async (reason) => {
      await startTake('check');
      await event({ type: 'error', reason });
      await flush();
      expect(screen.getByTestId('check-intro')).toBeTruthy();
      expect(screen.queryByTestId('recite-bar')).toBeNull();
      expect(screen.getByTestId('recite-mic')).toBeTruthy();
    },
  );

  it('[RECITE-32] Mark mistakes: on from the start, the mic says so, the take marks mistakes; turned off, it stays off', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true });
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    // Nothing set yet: the switch is on, and the mic starts Recite marking mistakes.
    expect(screen.getByTestId('recite-mistakes-on')).toBeTruthy();
    expect(screen.getByTestId('recite-mic', { includeHiddenElements: true }).props.accessibilityLabel).toBe('Recite and mark mistakes');
    expect(screen.getByTestId('recite-mic-badge-check', { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(screen.getByTestId('recite-mode-recite'));
    await flush();
    await flush();
    expect(mockLive.start).toMatchObject({ follow: false });
    // Off again: a plain Recite take.
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null, start: A23 } });
    await openResult();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    fireEvent.press(screen.getByTestId('recite-close'));
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    expect(screen.getByTestId('recite-mistakes-on')).toBeTruthy();
    fireEvent.press(screen.getByTestId('recite-mistakes'));
    expect(screen.getByTestId('recite-mistakes-off')).toBeTruthy();
    expect(screen.getByTestId('recite-mic', { includeHiddenElements: true }).props.accessibilityLabel).toBe('Recite');
  });

  it('without Premium: Mark mistakes is off with a lock, and a tap opens the Premium page, not a take', async () => {
    mockPremium.has = false;
    setReciteCheckSettings('u1', { noticeSeen: true, markMistakes: true });
    await open();
    // Kept on, but the account doesn't have it: the mic starts a plain Recite.
    expect(screen.getByLabelText('Recite')).toBeTruthy();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    expect(screen.getByTestId('recite-mistakes-locked')).toBeTruthy();
    expect(screen.getByLabelText('Mark mistakes, part of Premium, locked')).toBeTruthy();
    fireEvent.press(screen.getByTestId('recite-mistakes'));
    await flush();
    expect(screen.queryByTestId('recite-mode-menu')).toBeNull();
    expect(screen.getByTestId('check-intro')).toBeTruthy();
    // The paid side is Premium, with no feature name and no price (Majd, Nov 14 2026).
    expect(screen.getByText('Mark my mistakes')).toBeTruthy();
    expect(screen.getByText('Get Premium')).toBeTruthy();
    expect(screen.getByText('For recitation in Hafs ʿan ʿĀṣim. Part of Premium; following along stays free. It’s AI and can make mistakes.')).toBeTruthy();
    expect(screen.queryByText(/[$€£]|\d+(\.\d+)? ?(USD|a month|\/mo)/)).toBeNull();
    expect(screen.getByText('Can’t afford it? Apply for support')).toBeTruthy();
    expect(mockLive.start).toBeUndefined();
  });

  it('Get Premium in Revisely Dev: it says it is free, then turns Premium on and the switch unlocks', async () => {
    mockPremium.has = false;
    const alert = jest.spyOn(Alert, 'alert');
    setReciteCheckSettings('u1', { noticeSeen: true });
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    fireEvent.press(screen.getByTestId('recite-mistakes'));
    await flush();
    fireEvent.press(screen.getByTestId('check-intro-get'));
    const [title, message, buttons] = alert.mock.calls[alert.mock.calls.length - 1];
    expect(title).toBe('Premium in Revisely Dev');
    expect(message).toMatch(/Free while testing: nothing is charged/);
    const { setDevPremium } = jest.requireMock('../../../lib/premium');
    await act(async () => buttons!.find((b) => b.text === 'Turn on')!.onPress!());
    expect(setDevPremium).toHaveBeenCalledWith(true);
    expect(screen.queryByTestId('check-intro')).toBeNull();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    // On from the start (RECITE-32), now that the account has it.
    expect(screen.getByTestId('recite-mistakes-on')).toBeTruthy();
    expect(screen.queryByTestId('recite-mistakes-locked')).toBeNull();
    alert.mockRestore();
  });

  it('[PREM-1] in early access the intro says Premium is free now, with no end date yet, and kept for life, hides Apply for support, and Get Premium gives it', async () => {
    // The store app's look: the Account page's new look drops these words (below).
    setAccountDesignEnabledForTests(false);
    mockPremium.has = false;
    mockEarly.on = true;
    const alert = jest.spyOn(Alert, 'alert');
    setReciteCheckSettings('u1', { noticeSeen: true });
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    fireEvent.press(screen.getByTestId('recite-mistakes'));
    await flush();
    expect(screen.getByTestId('check-intro-early')).toBeTruthy();
    expect(screen.getByText(/Premium is free for everyone during early access, which has no end date yet\. After it ends, Premium will be paid, and you’ll keep it for life, bi-idhnillah\./)).toBeTruthy();
    expect(screen.queryByText('Can’t afford it? Apply for support')).toBeNull();
    expect(screen.queryByText(/trial/i)).toBeNull();
    const { claimEarlyAccess } = jest.requireMock('../../../lib/earlyAccess');
    await act(async () => fireEvent.press(screen.getByTestId('check-intro-get')));
    expect(claimEarlyAccess).toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalledWith('Premium in Revisely Dev', expect.anything(), expect.anything());
    expect(screen.queryByTestId('check-intro')).toBeNull();
    alert.mockRestore();
    setAccountDesignEnabledForTests(undefined);
    mockEarly.on = false;
  });

  it('[PREM-1] with the Account page’s new look (Revisely Dev) the intro says nothing about early access, still hides Apply for support, and Get Premium still gives it', async () => {
    mockPremium.has = false;
    mockEarly.on = true;
    setReciteCheckSettings('u1', { noticeSeen: true });
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    fireEvent.press(screen.getByTestId('recite-mistakes'));
    await flush();
    expect(screen.getByTestId('check-intro')).toBeTruthy();
    expect(screen.queryByTestId('check-intro-early')).toBeNull();
    expect(screen.queryByText(/early access/i)).toBeNull();
    expect(screen.queryByText('Can’t afford it? Apply for support')).toBeNull();
    const { claimEarlyAccess } = jest.requireMock('../../../lib/earlyAccess');
    await act(async () => fireEvent.press(screen.getByTestId('check-intro-get')));
    expect(claimEarlyAccess).toHaveBeenCalled();
    mockEarly.on = false;
  });

  it('Apply for support opens the program’s page with the account’s one-time link', async () => {
    mockPremium.has = false;
    setReciteCheckSettings('u1', { noticeSeen: true });
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    fireEvent.press(screen.getByTestId('recite-mistakes'));
    await flush();
    await act(async () => fireEvent.press(screen.getByTestId('check-intro-support')));
    const { openBrowserAsync } = jest.requireMock('expo-web-browser');
    expect(openBrowserAsync).toHaveBeenCalledWith('https://dev.revisely.app/apply/#c=one-time');
  });
});

describe('the Stop trace (Revisely Dev: a freeze after Stop leaves a trace for the next launch)', () => {
  const trace = async () => {
    const raw = await AsyncStorage.getItem(STOP_TRACE_KEY);
    return raw ? (JSON.parse(raw) as { mode: string; status: string; take: string; steps: { s: string }[] }) : null;
  };
  /** iOS presents the summary's modal (React Native's jest Modal never calls onShow). */
  const presented = () =>
    act(async () => {
      for (const m of screen.UNSAFE_getAllByType(Modal)) if (m.props.visible !== false) m.props.onShow?.();
    });

  it('Stop writes it, each step after adds to it, and the take’s result in the bar removes it', async () => {
    await startTake('check');
    expect(await trace()).toBeNull();
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    const atStop = await trace();
    expect(atStop).toMatchObject({ mode: 'check', status: 'listening', take: 't1' });
    expect(atStop!.steps.map((s) => s.s)).toEqual(expect.arrayContaining(['stop', 'mic-off', 'audio-mode']));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, start: A23, secs: 12, marks: [], score: null } });
    await flush();
    // The take's result in the bar is the end of Stop (nothing opens by itself, Nov 22 2026): the trace goes.
    expect(screen.getByTestId('recite-result')).toBeTruthy();
    expect(screen.queryByTestId('take-summary')).toBeNull();
    expect(await trace()).toBeNull();
  });

  it('a take that ends without a summary (its start never found) removes it too', async () => {
    await startTake('recite', null);
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    expect(await trace()).not.toBeNull();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, start: null, secs: 12, marks: [], score: null } });
    await flush();
    expect(screen.queryByTestId('take-summary')).toBeNull();
    expect(await trace()).toBeNull();
  });

  it('leaving the reader before the answer removes it', async () => {
    await startTake('recite');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    expect(await trace()).not.toBeNull();
    screen.unmount();
    await flush();
    expect(await trace()).toBeNull();
  });
});

describe('screen readers during a take', () => {
  it('the bar is not a live region (its clock would be spoken every second over the recitation); only where the take started is said', async () => {
    await startTake('check');
    const announce = AccessibilityInfo.announceForAccessibility as jest.Mock;
    const said = announce.mock.calls.map((c) => String(c[0]));
    expect(said).toEqual([expect.stringMatching(/^Started at An.Naml, 3rd.page$/)]);
    expect(screen.getByTestId('recite-middle').props.accessibilityLiveRegion).toBeUndefined();
    for (let i = 0; i < 3; i++) {
      await act(async () => mockMic!.onAudio(new Int16Array(16000)));
      await event({ type: 'at', w: A23 + i });
    }
    expect(screen.getByTestId('recite-time').props.children).toBe('0:03');
    expect(announce.mock.calls).toHaveLength(1);
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).not.toHaveBeenCalled();
  });
});

describe('[RECITE-7] nothing offers a take over just the mistakes (Majd, Nov 23 2026)', () => {
  const { remember, resetMemoryForTests } = jest.requireActual('../../../lib/reciteMemory/store');
  const wrongAt = (s: number, a: number) => ({ id: `${s}:${a}:word`, w: words.verseFirstWord(s, a) + 1, ayah: [s, a], kind: 'word', sure: 'clear', heard: 'x', heardExact: false });
  const finish = async (marks: object[], start = A23) => {
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 40, start, secs: 30, marks, score: null } } as LiveEvent);
    await flush();
  };

  beforeEach(() => resetMemoryForTests());

  it('a take’s summary with mistakes has Recite again and Done, and no such button', async () => {
    await startTake('check');
    const marks = [wrongAt(27, 24), wrongAt(27, 26)];
    for (const mark of marks) await event({ type: 'mark', mark } as LiveEvent);
    await finish(marks);
    await settle(() => expect(screen.getByTestId('recite-result')).toBeTruthy());
    await openResult();
    expect(screen.queryByTestId('take-summary-drill')).toBeNull();
    expect(screen.queryByText('Recite the mistakes again')).toBeNull();
    expect(screen.queryByTestId('take-summary-before')).toBeNull();
    expect(screen.getByTestId('take-summary-again')).toBeTruthy();
    expect(screen.getByTestId('take-summary-done')).toBeTruthy();
  });

  it('the held mic on a page with remembered mistakes has no row for them; they still show on the page', async () => {
    const [from, end] = words.pageRange(379);
    await remember('u1', {
      id: 'mem-1',
      kind: 'take',
      take: 'old',
      createdAt: Date.UTC(2026, 10, 14, 18),
      rev: Date.UTC(2026, 10, 14, 18),
      day: '2026-11-14',
      level: 'words',
      hidden: false,
      from,
      to: end - 1,
      secs: 60,
      mistakes: 2,
      tajweed: 0,
      unclear: 0,
      accuracy: 0.9,
      marks: [wrongAt(27, 24), wrongAt(27, 26)],
      passed: [],
      recordingId: null,
    });
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    await settle(() => expect(screen.queryAllByTestId('past-highlight-word').length).toBeGreaterThan(0));
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    await flush();
    expect(screen.getByTestId('recite-mode-menu')).toBeTruthy();
    expect(screen.queryByTestId('recite-mode-drill')).toBeNull();
    expect(screen.queryByText(/mistakes? here/)).toBeNull();
    expect(screen.getByTestId('recite-mode-test')).toBeTruthy();
  });
});

describe('a voice search with one result opens the reader at the ayah, nothing listening (SEARCH-4)', () => {
  // Majd, Nov 17 2026: "it takes me to the mushaf with the verse highlighted without it still recording".
  it('the reader opens on the ayah found, highlighted, and starts no take: the mic waits for a tap', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true });
    mockRoute.params = { pageNumber: 379, source: 'search', highlight: { sura: 27, ayah: 25, last: { sura: 27, ayah: 25 } } };
    render(<QuranReaderScreen />);
    await flush();
    await flush();
    await flush();
    expect(mockLive.start).toBeFalsy();
    expect(mockMic).toBeNull();
    expect(screen.queryByTestId('recite-bar')).toBeNull();
  });
});

describe('Test me is one spot test (RECITE-8; Majd, Nov 23 2026: "there should only be one spot test at a time")', () => {
  // Al-Mulk (pages 562–564, juz 29) and page 604 (juz 30) memorized. Math.random at 0 takes the first start: Al-Mulk 1.
  beforeEach(() => {
    mockState.pages = [562, 563, 564, 604].map((pageNumber) => ({ pageNumber, status: 'memorized' }));
    jest.spyOn(Math, 'random').mockReturnValue(0);
  });
  afterEach(() => (Math.random as jest.Mock).mockRestore());

  /** The test from Al-Mulk 1 at one page: to the end of the ayah that ends page 562. */
  /** Where a test from Al-Mulk 1 ends, by the length rule (lib/reciteLive/testMe, its own tests). */
  const endFrom = (pages: 1 | 2) => pickTest(ayahsBetween(ayahKey(67, 1), ayahKey(67, 30)), words, { pages, random: () => 0 })!.last;
  const spot = () => {
    const first = words.verseFirstWord(67, 1);
    const next = words.verseFirstWord(67, 2);
    const last = endFrom(1);
    return { first, next, last, end: words.ref(last) };
  };
  async function openSheet() {
    setReciteCheckSettings('u1', { noticeSeen: true });
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    fireEvent.press(screen.getByTestId('recite-mode-test'));
    await flush();
    expect(screen.getByTestId('test-me-sheet')).toBeTruthy();
  }
  async function openTest(pick: 'all' | 'juz-30' = 'all') {
    // Where from is a setting now (Settings → Mushaf and Recite → Spot tests).
    setReciteCheckSettings('u1', { testJuz: pick === 'juz-30' ? 30 : null });
    await openSheet();
    fireEvent.press(screen.getByTestId('test-me-start'));
    await flush();
    await flush();
  }
  /** The take: found where the reciter carried on, said up to `upTo`, then the final answer. */
  async function reciteTo(take: string, upTo: number) {
    const { first, next, last } = spot();
    await event({ type: 'ready', take, protocol: 6 });
    await event({ type: 'locked', w: next, s: 67, a: 2 });
    await event({ type: 'said', upTo } as LiveEvent);
    await flush();
    await event({ type: 'done', result: { v: 2, take, from: first, to: last + 1, start: next, secs: 40, marks: [], score: null } } as LiveEvent);
    await flush();
  }

  it('in the mic’s menu: locked without Premium (a tap opens the Premium page); with nothing memorized it says so', async () => {
    mockPremium.has = false;
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    expect(screen.getByLabelText('Test me, part of Premium, locked')).toBeTruthy();
    fireEvent.press(screen.getByTestId('recite-mode-test'));
    await flush();
    expect(screen.getByTestId('check-intro')).toBeTruthy();
    expect(screen.queryByTestId('test-me-sheet')).toBeNull();
    screen.unmount();
    mockPremium.has = true;
    mockState.pages = [];
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    expect(screen.getByText('Mark what you’ve memorized first')).toBeTruthy();
    fireEvent.press(screen.getByTestId('recite-mode-test'));
    expect(screen.queryByTestId('test-me-sheet')).toBeNull();
  });

  it('[RECITE-8] the sheet: what the test will be, Start, and a quiet Test settings that opens Settings over the reader and comes back', async () => {
    await openSheet();
    expect(screen.getByTestId('test-me-summary').props.children).toBe('1 page · Everything you’ve memorized');
    expect(screen.getByTestId('test-me-start')).toBeTruthy();
    fireEvent.press(screen.getByTestId('test-me-settings'));
    await flush();
    expect(mockNavigation.push).toHaveBeenCalledWith('Settings', { page: 'mushaf' });
    // A juz chosen there, and the reader in front again: the sheet is back, saying so.
    await act(async () => setReciteCheckSettings('u1', { testJuz: 30 }));
    mockFocus.focused = false;
    screen.rerender(<QuranReaderScreen />);
    mockFocus.focused = true;
    screen.rerender(<QuranReaderScreen />);
    await flush();
    expect(screen.getByTestId('test-me-summary').props.children).toBe('1 page · Juz 30');
    await act(async () => setReciteCheckSettings('u1', { testJuz: null }));
  });

  it('[RECITE-8] a line under the header fills from the right as the test goes; off in Settings, none', async () => {
    await openTest();
    const { next, last } = spot();
    await event({ type: 'ready', take: 'p1', protocol: 6 });
    await event({ type: 'locked', w: next, s: 67, a: 2 });
    await event({ type: 'said', upTo: next + Math.floor((last - next) / 2) } as LiveEvent);
    await flush();
    const line = screen.getByTestId('test-progress');
    expect(line.props.accessibilityValue.now).toBeGreaterThan(20);
    expect(line.props.accessibilityValue.now).toBeLessThan(80);
    // It fills from the right, in both languages.
    expect(StyleSheet.flatten(screen.getByTestId('test-progress-fill').props.style)).toMatchObject({ right: 0 });
    expect(StyleSheet.flatten(line.props.style)).toMatchObject({ direction: 'ltr' });
    await act(async () => setReciteCheckSettings('u1', { testProgress: false }));
    expect(screen.queryByTestId('test-progress')).toBeNull();
    await act(async () => setReciteCheckSettings('u1', { testProgress: true }));
    // The take ends here, its record kept within this test.
    const { first } = spot();
    await event({ type: 'done', result: { v: 2, take: 'p1', from: first, to: last + 1, start: next, secs: 40, marks: [], score: null } } as LiveEvent);
    await flush();
    await flush();
    expect(screen.queryByTestId('test-progress')).toBeNull();
  });

  it('[RECITE-8] the length set sets how far the take goes', async () => {
    await act(async () => setReciteCheckSettings('u1', { testPages: 2 }));
    await openSheet();
    expect(screen.getByTestId('test-me-summary').props.children).toBe('2 pages · Everything you’ve memorized');
    fireEvent.press(screen.getByTestId('test-me-start'));
    await flush();
    await flush();
    const end = words.ref(endFrom(2));
    expect(mockLive.start).toMatchObject({ s: 67, a: 1, s2: end.sura, a2: end.ayah });
    // The bar says its length once the reciter is found, where no word shows (RECITE-8).
    await event({ type: 'ready', take: 'p2', protocol: 6 });
    await event({ type: 'locked', w: words.verseFirstWord(67, 2), s: 67, a: 2 });
    expect(screen.getByTestId('recite-status').props.children).toBe('2 pages');
    await act(async () => setReciteCheckSettings('u1', { testPages: 1 }));
  });

  it('the page turned to its verse and hidden but for it; a Mark mistakes take looking in that verse and the next', async () => {
    await openTest();
    const { next, end } = spot();
    expect(mockLive.start).toMatchObject({ type: 'start', s: 67, a: 1, startBy: [67, 2], s2: end.sura, a2: end.ayah, follow: false });
    expect(mockLive.start?.startIn).toBeUndefined();
    expect(mockPager.scrolled).toContain(562);
    expect(screen.getByTestId('recite-eye-group')).toBeTruthy();
    // As any take: starting, then listening until the reciter is found, so they know it hears them (RECITE-8).
    expect(screen.getByTestId('recite-status').props.children).toBe('Starting…');
    await event({ type: 'ready', take: 't1', protocol: 6 });
    expect(screen.getByTestId('recite-status').props.children).toBe('Listening…');
    // The whole verse is shown already: ‹ shows the next ayah's first word.
    mockLive.sent = [];
    fireEvent.press(screen.getByTestId('recite-next-word'));
    expect(mockLive.sent).toContainEqual({ type: 'hint', w: next, what: 'word' });
  });

  it('a juz picked: only there', async () => {
    await openTest('juz-30');
    expect(mockLive.start).toMatchObject({ s: 112, a: 1, startBy: [112, 2], s2: 114, a2: 6 });
  });

  it('it stops by itself at its end and says Hasbuk; no next test; the bar’s result opens the summary', async () => {
    await openTest();
    const { first, next, last } = spot();
    await event({ type: 'ready', take: 't1', protocol: 6 });
    await event({ type: 'locked', w: next, s: 67, a: 2 });
    mockLive.sent = [];
    await event({ type: 'said', upTo: last } as LiveEvent);
    await flush();
    expect(mockLive.sent).toContainEqual(expect.objectContaining({ type: 'end' }));
    await event({ type: 'done', result: { v: 2, take: 't1', from: first, to: last + 1, start: next, secs: 40, marks: [], score: null } } as LiveEvent);
    await flush();
    expect(screen.getByTestId('hasbuk', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('take-summary')).toBeNull();
    expect(screen.queryByTestId('recite-next')).toBeNull();
    fireEvent.press(screen.getByTestId('recite-result'));
    await flush();
    expect(screen.getByTestId('take-summary-spot-test')).toHaveTextContent('Test · 1 page · Finished');
    expect(screen.getByText('Test me again')).toBeTruthy();
  });

  it('Hasbuk goes by itself, and takes no touches', async () => {
    await openTest();
    await reciteTo('t1', spot().last);
    const note = screen.getByTestId('hasbuk', { includeHiddenElements: true });
    expect(note.props.pointerEvents).toBe('none');
    await act(async () => {
      await new Promise((r) => setTimeout(r, HASBUK_MS + 50));
    });
    expect(screen.queryByTestId('hasbuk', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('recite-result')).toBeTruthy();
  });

  it('stopped early: the bar says so, no Hasbuk, and its summary too', async () => {
    await openTest();
    await reciteTo('t1', words.verseRange(67, 2)[1] - 1);
    expect(screen.queryByTestId('hasbuk', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('recite-result')).toHaveTextContent(/Stopped early/);
    fireEvent.press(screen.getByTestId('recite-result'));
    await flush();
    expect(screen.getByTestId('take-summary-spot-test')).toHaveTextContent('Test · 1 page · Stopped early');
  });

  it('Test me again from the summary is a new test at the same length', async () => {
    await openTest();
    await reciteTo('t1', spot().last);
    fireEvent.press(screen.getByTestId('recite-result'));
    await flush();
    mockLive.start = undefined;
    fireEvent.press(screen.getByText('Test me again'));
    await flush();
    await flush();
    await settle(() => expect(mockLive.start).toMatchObject({ s: 67, a: 1, startBy: [67, 2] }));
    // A test again: its progress line under the header, and the bar starting as any take does.
    expect(screen.getByTestId('test-progress')).toBeTruthy();
    expect(screen.getByTestId('recite-status').props.children).toBe('Starting…');
  });

  it('✕ ends it: the page as it was', async () => {
    await openTest();
    await reciteTo('t1', spot().last);
    fireEvent.press(screen.getByTestId('recite-close'));
    await flush();
    expect(screen.queryByTestId('recite-bar')).toBeNull();
    expect(screen.queryByTestId('recite-eye-group')).toBeNull();
    expect(screen.getByTestId('recite-mic')).toBeTruthy();
  });

  it('the notice closed without agreeing: the test ends, and the next take is an ordinary one', async () => {
    await open();
    fireEvent(screen.getByTestId('recite-mic'), 'longPress');
    fireEvent.press(screen.getByTestId('recite-mode-test'));
    await flush();
    fireEvent.press(screen.getByTestId('test-me-start'));
    // The notice takes its turn once the where-from sheet has gone (SHEET-1; in Jest, the fallback about a second on).
    await settle(() => expect(screen.getByTestId('recite-notice-sheet')).toBeTruthy());
    expect(mockLive.start).toBeUndefined();
    const { ReciteNoticeSheet } = require('../../../components/reciteLive/ReciteNoticeSheet');
    await act(async () => screen.UNSAFE_getByType(ReciteNoticeSheet).props.onClose());
    await flush();
    // The page as it was, and a tap on the mic is a Recite take on the page.
    expect(screen.queryByTestId('recite-eye-group')).toBeNull();
    await act(async () => setReciteCheckSettings('u1', { noticeSeen: true }));
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    // An ordinary take on the page, with Mark mistakes as it is (on from the start, RECITE-32): not the test's.
    expect(mockLive.start).toMatchObject({ s: 27, a: 23, startBy: expect.any(Array), follow: false });
    expect(screen.getByTestId('recite-status').props.children).toBe('Starting…');
  });

  it('a test whose start is never found ends with the take: nothing kept, no Hasbuk (RECITE-27)', async () => {
    await openTest();
    const { first, last } = spot();
    await event({ type: 'ready', take: 't1', protocol: 6 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: first, to: last + 1, start: null, secs: 6, marks: [], score: null } } as LiveEvent);
    await flush();
    expect(screen.queryByTestId('recite-bar')).toBeNull();
    expect(screen.queryByTestId('hasbuk', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('recite-eye-group')).toBeNull();
  });
});

describe('an immersive page during a take (Majd, Nov 15 2026: a tap hides the header and the bar)', () => {
  const statusBarHidden = () => screen.UNSAFE_getByType(StatusBar).props.hidden;
  const tapPage = () => act(async () => fireEvent.press(screen.getByLabelText('The page', { includeHiddenElements: true })));

  it('a tap on the page puts the header and the bar away, the status bar stays and the take’s time shows by the page number; a tap brings them back', async () => {
    await startTake('recite');
    expect(screen.getByTestId('recite-bar')).toBeTruthy();
    await tapPage();
    expect(screen.queryByTestId('recite-bar')).toBeNull();
    expect(screen.getByTestId('recite-bar', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('reader-back')).toBeNull();
    expect(statusBarHidden()).toBe(false);
    expect(screen.getByTestId('reader-take-time')).toHaveTextContent('0:00');
    // The take goes on underneath.
    await act(async () => mockMic!.onAudio(new Int16Array(16000)));
    expect(mockLive.audio).toBe(16000);
    expect(screen.getByTestId('reader-take-time')).toHaveTextContent('0:01');
    await tapPage();
    expect(screen.getByTestId('recite-bar')).toBeTruthy();
    expect(screen.getByTestId('reader-back')).toBeTruthy();
  });

  it('the take’s time brings them back too', async () => {
    await startTake('recite');
    await tapPage();
    fireEvent.press(screen.getByTestId('reader-take-activity'));
    expect(screen.getByTestId('recite-bar')).toBeTruthy();
  });

  it('a mark’s card brings them back', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: { id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'likely', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await tapPage();
    expect(screen.queryByTestId('recite-bar')).toBeNull();
    const { wordBox } = require('../../../lib/reciteLive/geometry');
    const b = wordBox(words, UTIYAT);
    await act(async () => {
      mockPager.onTapPoint?.(379, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (r: { x0: number; y0: number; x1: number; y1: number }) => ({
        x: r.x0,
        y: r.y0 + 100,
        width: r.x1 - r.x0,
        height: r.y1 - r.y0,
      }));
    });
    expect(screen.getByTestId('mark-card', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('recite-bar', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.UNSAFE_getByProps({ testID: 'reader-quiet-header' }).props.accessibilityElementsHidden).toBe(true);
  });

  it('the take’s end brings them back (leaving the app ends it)', async () => {
    await startTake('recite');
    await tapPage();
    await toBackground();
    expect(mockLive.sent).toContainEqual(expect.objectContaining({ type: 'end' }));
    expect(screen.getByTestId('recite-bar')).toBeTruthy();
  });

  it('with VoiceOver or TalkBack the bar never goes: Stop is always there', async () => {
    // React Native's jest setup mocks it (false); on for this test only.
    const enabled = AccessibilityInfo.isScreenReaderEnabled as jest.Mock;
    enabled.mockImplementation(async () => true);
    try {
      await startTake('recite');
      await tapPage();
      expect(screen.getByTestId('recite-bar')).toBeTruthy();
      expect(screen.getByTestId('recite-stop')).toBeTruthy();
    } finally {
      enabled.mockImplementation(async () => false);
    }
  });

  it('outside a take the page’s tap is as before: the controls come and go, and the status bar with them', async () => {
    await open();
    expect(screen.getByTestId('recite-mic')).toBeTruthy();
    expect(statusBarHidden()).toBe(false);
    await tapPage();
    expect(screen.queryByTestId('recite-mic')).toBeNull();
    expect(statusBarHidden()).toBe(true);
  });
});

describe('peeked words (Majd, Nov 15 2026: on the page in quiet grey, and in the summary)', () => {
  const hide = () => fireEvent.press(screen.getByTestId('recite-eye'));
  const peek = () => fireEvent.press(screen.getByTestId('recite-next-word'));
  const finish = async (marks: object[] = [], start = A23) => {
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 40, start, secs: 30, marks, score: null } } as LiveEvent);
    await flush();
  };

  it('a word shown with ‹ stays in quiet grey on the page: shown again, and once recited', async () => {
    await startTake('recite');
    expect(screen.queryAllByTestId('live-peeked')).toHaveLength(0);
    hide();
    peek();
    peek();
    expect(screen.getAllByTestId('live-peeked')).toHaveLength(2);
    hide();
    expect(screen.getAllByTestId('live-peeked')).toHaveLength(2);
    await event({ type: 'said', upTo: A23 + 5 } as LiveEvent);
    expect(screen.getAllByTestId('live-peeked')).toHaveLength(2);
  });

  it('‹‹: every word of the ayah not yet shown is a peek; words already recited aren’t', async () => {
    await startTake('recite');
    await event({ type: 'said', upTo: A23 + 1 } as LiveEvent);
    hide();
    fireEvent.press(screen.getByTestId('recite-whole-ayah'));
    const [from, to] = words.verseRange(27, 23);
    expect(screen.getAllByTestId('live-peeked')).toHaveLength(to - from - 2);
  });

  it('a peeked word with a mistake keeps its highlight, unveiled', async () => {
    await startTake('check');
    hide();
    peek();
    expect(screen.getAllByTestId('live-peeked')).toHaveLength(1);
    // The reciter's word (still hidden until it's said, RECITE-6).
    await event({ type: 'mark', mark: { id: 'p', w: A23, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'x', heardExact: false } });
    expect(screen.queryAllByTestId('live-peeked')).toHaveLength(0);
  });

  it('the summary: “2 words peeked” and a row per ayah, which shows it on the page', async () => {
    await startTake('recite');
    hide();
    peek();
    peek();
    await finish();
    await settle(() => expect(screen.getByTestId('recite-result')).toBeTruthy());
    await openResult();
    expect(screen.getByTestId('take-summary-peeked')).toHaveTextContent('2 words peeked');
    const rows = screen.getAllByTestId('take-summary-peeked-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(/Peeked · An.Naml, 3rd.page/);
    mockPager.scrolled = [];
    fireEvent.press(rows[0]);
    expect(mockPager.scrolled).toContain(379);
  });

  it('[RECITE-7] a Check take with only peeks lists them, and offers no take over them', async () => {
    const a25 = words.verseFirstWord(27, 25);
    await startTake('check', a25);
    hide();
    peek();
    await finish([], a25);
    await settle(() => expect(screen.getByTestId('recite-result')).toBeTruthy());
    await openResult();
    expect(screen.getByTestId('take-summary-peeked')).toHaveTextContent('1 word peeked');
    expect(screen.queryByTestId('take-summary-drill')).toBeNull();
  });

  it('Test me: a word peeked is listed in its summary', async () => {
    mockState.pages = [562, 563, 564].map((pageNumber) => ({ pageNumber, status: 'memorized' }));
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);
    try {
      setReciteCheckSettings('u1', { noticeSeen: true });
      await open();
      fireEvent(screen.getByTestId('recite-mic'), 'longPress');
      fireEvent.press(screen.getByTestId('recite-mode-test'));
      await flush();
      fireEvent.press(screen.getByTestId('test-me-start'));
      await flush();
      await flush();
      const first = words.verseFirstWord(67, 1);
      const last = words.pageRange(562)[1] - 1;
      await event({ type: 'ready', take: 't1', protocol: 6 });
      peek();
      await event({ type: 'locked', w: first, s: 67, a: 1 });
      await event({ type: 'said', upTo: last } as LiveEvent);
      await flush();
      await event({ type: 'done', result: { v: 2, take: 't1', from: first, to: last + 1, start: first, secs: 12, marks: [], score: null } } as LiveEvent);
      await flush();
      fireEvent.press(screen.getByTestId('recite-result'));
      await flush();
      expect(screen.getByTestId('take-summary-peeked')).toHaveTextContent('1 word peeked');
    } finally {
      random.mockRestore();
    }
  });

  it('peeks never count in the score', async () => {
    await startTake('check');
    hide();
    peek();
    peek();
    await event({ type: 'said', upTo: A23 + 3 } as LiveEvent);
    expect(screen.getByTestId('recite-score')).toHaveTextContent('100%');
  });
});

describe('recite anywhere in the Qur’an (Majd, Nov 15 2026: step 2; protocol 7)', () => {
  it('a take from the mic lets the checker look in the whole Qur’an too, beside the page', async () => {
    await startTake('recite', null);
    expect(mockLive.start).toMatchObject({ startBy: expect.any(Array), startIn: 'quran' });
  });

  it('found elsewhere in the Qur’an: the reader turns there, the cursor shows, VoiceOver hears where', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await startTake('recite', null);
    const a1 = words.verseFirstWord(67, 1);
    mockPager.scrolled = [];
    await event({ type: 'locked', w: a1 + 2, s: 67, a: 1, where: 'quran' } as LiveEvent);
    expect(mockPager.scrolled).toEqual([words.pageOf(a1)]);
    expect(announce).toHaveBeenCalledWith('Started at Al-Mulk');
    await event({ type: 'at', w: a1 + 3 });
    expect(screen.getByTestId('recite-words')).toBeTruthy();
    // The page turned by the take sends no `seek` (only a hand turn does).
    expect(mockLive.sent.filter((f) => (f as { type: string }).type === 'seek')).toEqual([]);
  });

  it('never found anywhere: still silent', async () => {
    await startTake('recite', null);
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, start: null, secs: 6, marks: [], score: null } } as LiveEvent);
    await flush();
    expect(screen.queryByTestId('take-summary')).toBeNull();
    expect(screen.getByTestId('recite-mic')).toBeTruthy();
  });
});

describe('long takes (Nov 20 2026): Stop always ends in a summary, and the take is kept', () => {
  const { memoryRecords, resetMemoryForTests } = jest.requireActual('../../../lib/reciteMemory/store');
  const { setStopBudgetForTests, setLiveBatchForTests } = jest.requireActual('../../../components/reciteLive/useLiveRecitation');
  const captured = jest.requireMock('@sentry/react-native').captureMessage as jest.Mock;
  /** When this test began: takes started before it are an earlier test's (see `taken`). */
  let began = 0;
  beforeEach(() => {
    began = Date.now();
    resetMemoryForTests();
    captured.mockClear();
  });
  afterEach(() => {
    setStopBudgetForTests();
    setLiveBatchForTests(0);
  });
  // Each waits for Recite's memory to write the take (800 ms to settle), on a loaded runner too.
  jest.setTimeout(20_000);
  const wrong = { id: `${UTIYAT}:word:sound`, w: UTIYAT, ayah: [27, 23], kind: 'word', heard: 'وَأُوهِيَتْ', sure: 'clear' };
  // This test's take: the newest one started since the test began. An earlier test's take can still be written after
  // this test's reset: a reader cleaned up mid-take keeps its take (RECITE-12), and a recording saved after its reader
  // has gone joins the take's record 800 ms later (useRememberTake's SETTLE_MS). The Test me take with a peek did that
  // and landed in RECITE-27's "nothing kept" on a loaded runner (PR #1003's Fast checks, Nov 26 2026).
  const taken = () =>
    (memoryRecords('u1') as { kind: string; createdAt: number; unfinished?: boolean; mistakes: number; recordingId: string | null; to: number }[])
      .filter((r) => r.kind === 'take' && r.createdAt >= began)
      .sort((a, b) => b.createdAt - a.createdAt)[0];
  /** A take that reached An-Naml 23's seventh word, with one wrong word. */
  async function reciteSome() {
    await startTake('check');
    await event({ type: 'at', w: A23 + 8 }); // nine words: enough of a long ayah to count (RECITE-27)
    await event({ type: 'said', upTo: A23 + 6 });
    await event({ type: 'mark', mark: wrong as never });
    await event({ type: 'score', reached: 7, mistakes: 1, tajweed: 0, accuracy: 6 / 7 } as never);
  }
  const messages = () => captured.mock.calls.map((c) => c[0]);

  it('[RECITE-27] the mic pressed and nothing said is not a take: no summary, nothing kept, a word on why', async () => {
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23, secs: 2, marks: [], score: null } } as never);
    await settle(() => expect(screen.getByText('Recite at least one ayah for it to count.')).toBeTruthy());
    expect(screen.queryByTestId('recite-result')).toBeNull();
    expect(screen.queryByTestId('take-summary-score')).toBeNull();
    await flush();
    expect(taken()).toBeUndefined();
  });

  it('[RECITE-11] a take ready in the render it starts in (the phone’s engine): its checking still becomes its summary, and Skip closes it', async () => {
    // Majd's Dev take, Dec 11 2026: "it's stuck on this page and clicking skip doesn't do anything". The take before ended
    // with its summary; this one was listening by its first render, so it was taken for that one.
    await reciteSome();
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 9, start: A23, secs: 12, marks: [wrong], score: { reached: 9, mistakes: 1, tajweed: 0, accuracy: 8 / 9 } } as never });
    await settle(() => expect(screen.getByTestId('take-summary-score')).toBeTruthy());
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    fireEvent.press(screen.getByTestId('recite-close'));
    await flush();
    // The next take: ready at once.
    mockLive.readyAtOnce = { take: 't2', protocol: 6 };
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    const r = words.ref(A23);
    await event({ type: 'locked', w: A23, s: r.sura, a: r.ayah });
    await event({ type: 'at', w: A23 + 8 });
    await event({ type: 'said', upTo: A23 + 6 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await settle(() => expect(screen.getByTestId('take-checking')).toBeTruthy());
    // Its answer: the checking becomes its summary.
    await event({ type: 'done', result: { v: 2, take: 't2', from: A23, to: A23 + 9, start: A23, secs: 10, marks: [], score: { reached: 9, mistakes: 0, tajweed: 0, accuracy: 1 } } as never });
    await settle(() => expect(screen.queryByTestId('take-checking')).toBeNull());
    expect(screen.getByTestId('take-summary-score')).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    fireEvent.press(screen.getByTestId('recite-close'));
    await flush();
    // A third, ready at once too: Skip closes its checking.
    mockLive.readyAtOnce = { take: 't3', protocol: 6 };
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'locked', w: A23, s: r.sura, a: r.ayah });
    await event({ type: 'at', w: A23 + 8 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await settle(() => expect(screen.getByTestId('take-checking')).toBeTruthy());
    fireEvent.press(screen.getByTestId('take-summary-skip'));
    await flush();
    await settle(() => expect(screen.queryByTestId('take-checking')).toBeNull());
    await event({ type: 'done', result: { v: 2, take: 't3', from: A23, to: A23 + 9, start: A23, secs: 10, marks: [], score: { reached: 9, mistakes: 0, tajweed: 0, accuracy: 1 } } as never });
    await flush();
    // Skipped: nothing opens by itself; the bar has it.
    expect(screen.queryByTestId('take-summary-score')).toBeNull();
    expect(screen.getByTestId('recite-result')).toBeTruthy();
    mockLive.readyAtOnce = undefined;
  });

  it('[RECITE-11] no final answer within the budget: the summary shows what the take found, says its end wasn’t checked, and the take is kept unfinished', async () => {
    setStopBudgetForTests(40);
    await reciteSome();
    fireEvent.press(screen.getByTestId('recite-stop'));
    // (Whether it's up before the budget runs out depends on the runner's speed: not asserted.)
    await settle(() => expect(screen.getByTestId('recite-result')).toBeTruthy());
    await openResult();
    await settle(() => expect(screen.getByTestId('take-summary-unfinished')).toBeTruthy());
    expect(screen.getByTestId('take-summary-score')).toBeTruthy();
    await settle(() => expect(taken()).toMatchObject({ unfinished: true, mistakes: 1, recordingId: 'rec-1' }));
    expect(messages()).toContain('Recite: a take ended without its final answer');
    // The final answer after all, with a second mistake in the end that wasn't checked: the take is kept with it, and
    // nothing on the screen changes while the summary shows (Majd, Nov 30 2026: a mark never changes by itself).
    const second = { id: `${A23 + 7}:word:sound`, w: A23 + 7, ayah: [27, 23], kind: 'word', heard: 'عَرْشٌ', sure: 'clear' };
    await event({ type: 'mark', mark: second as never });
    await event({ type: 'score', reached: 9, mistakes: 2, tajweed: 0, accuracy: 7 / 9 } as never);
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 9, start: A23, secs: 12, marks: [wrong, second], score: { reached: 9, mistakes: 2, tajweed: 0, accuracy: 7 / 9 } } as never });
    await settle(() => expect(taken()).toMatchObject({ mistakes: 2 }));
    expect(taken()?.unfinished).toBeUndefined();
    expect(screen.getByTestId('take-summary-unfinished')).toBeTruthy();
    expect(screen.getByTestId('take-summary-mistakes').props.children).toBe('1 mistake');
    expect(screen.getAllByTestId('take-summary-finding-word')).toHaveLength(1);
    // Done: the bar says what the summary said.
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    expect(screen.getByTestId('recite-result').props.accessibilityLabel).toMatch(/ · 1 mistake\. Show your recitation$/);
    // Opened again from the bar: the answered take, its end checked.
    await openResult();
    await settle(() => expect(screen.queryByTestId('take-summary-unfinished')).toBeNull());
    expect(screen.getByTestId('take-summary-mistakes').props.children).toBe('2 mistakes');
    expect(screen.getAllByTestId('take-summary-finding-word')).toHaveLength(2);
  });

  it('[RECITE-11] the connection lost after the start was found: the same summary, the take kept, Sentry told', async () => {
    await reciteSome();
    await event({ type: 'error', reason: 'offline' });
    await act(async () => mockLive.onClose?.());
    await settle(() => expect(screen.getByTestId('recite-result')).toBeTruthy());
    await openResult();
    await settle(() => expect(screen.getByTestId('take-summary-unfinished')).toBeTruthy());
    await settle(() => expect(taken()).toMatchObject({ unfinished: true, mistakes: 1 }));
    const call = captured.mock.calls.find((c) => c[0] === 'Recite: a take ended without its final answer');
    expect(call?.[1]).toMatchObject({ tags: { recite_unfinished: 'failed', recite_failure: 'offline' } });
  });

  it('[RECITE-12] leaving the reader while Stop waits keeps the take (with its recording) and sends its Stop trace to Sentry', async () => {
    setStopBudgetForTests(60_000);
    await reciteSome();
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await flush();
    expect(await AsyncStorage.getItem(STOP_TRACE_KEY)).not.toBeNull();
    screen.unmount();
    await settle(() => expect(taken()).toMatchObject({ unfinished: true, mistakes: 1, recordingId: 'rec-1' }));
    const call = captured.mock.calls.find((c) => c[0] === "Recite: a take's Stop never reached the summary");
    expect(call).toBeTruthy();
    const trace = (call![1] as { extra: { trace: { steps: { s: string }[]; stats?: { events: number } } } }).extra.trace;
    expect(trace.steps.map((s) => s.s)).toContain('left');
    expect(trace.stats?.events).toBeGreaterThan(0);
    await settle(async () => expect(await AsyncStorage.getItem(STOP_TRACE_KEY)).toBeNull());
  });

  it('[RECITE-12] leaving mid-take keeps it too; a take whose start was never found leaves nothing', async () => {
    await reciteSome();
    screen.unmount();
    await settle(() => expect(taken()).toMatchObject({ unfinished: true, mistakes: 1 }));
    const since = Date.now();
    await startTake('check', null);
    screen.unmount();
    await flush();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 100));
    });
    expect(taken().createdAt).toBeLessThan(since);
  });

  it('[RECITE-10] events that come close together are applied together (a resume replays a whole take at once)', async () => {
    await startTake('check');
    // A window wide enough that a slow runner's acts all fall in it (the app's is 100 ms).
    setLiveBatchForTests(1500);
    // The first after a quiet moment shows at once; the rest wait for one update together.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1600));
    });
    await event({ type: 'at', w: A23 + 1 });
    await event({ type: 'at', w: A23 + 2 });
    await event({ type: 'said', upTo: A23 + 1 });
    expect(screen.getByTestId('recite-words')).toBeTruthy();
    const bar = () => screen.getByTestId('recite-middle').props.accessibilityLabel as string;
    // The first at once (its word before the cursor is said); the rest together.
    expect(bar()).toContain(words.uthmani(A23));
    expect(bar()).not.toContain(words.uthmani(A23 + 1));
    await settle(() => expect(bar()).toContain(words.uthmani(A23 + 1)));
    expect(bar()).not.toContain(words.uthmani(A23 + 2));
  });
});

describe('a resume the checker didn’t hold (long takes, Nov 20 2026)', () => {
  it('[RECITE-10] its re-check from the start never moves the page back: the cursor shows again once it passes where it was', async () => {
    await startTake('check');
    await event({ type: 'at', w: A23 + 8, t: 30 });
    await event({ type: 'said', upTo: A23 + 7 });
    const bar = () => screen.getByTestId('recite-middle').props.accessibilityLabel as string;
    expect(bar()).toContain(words.uthmani(A23 + 7));
    // Another instance: it holds nothing, and checks the take again from its start.
    await event({ type: 'ready', take: 't1', protocol: 8, from: 0 });
    await event({ type: 'locked', w: A23, s: 27, a: 23, t: 0.8 });
    await event({ type: 'at', w: A23 + 1, t: 2 });
    await event({ type: 'said', upTo: A23 });
    await event({ type: 'score', reached: 1, mistakes: 0, tajweed: 0, accuracy: 1 } as never);
    expect(bar()).toContain(words.uthmani(A23 + 7));
    expect(bar()).not.toContain(words.uthmani(A23 + 1));
    // A mark it finds again applies (by id).
    await event({ type: 'mark', mark: { id: `${A23 + 4}:word:sound`, w: A23 + 4, ayah: [27, 23], kind: 'word', heard: 'وَأُوهِيَتْ', sure: 'clear' } as never });
    expect(screen.getAllByTestId('live-mark-word').length).toBe(1);
    // Past where the page was: it follows again.
    await event({ type: 'at', w: A23 + 9, t: 31 });
    expect(bar()).toContain(words.uthmani(A23 + 8));
  });
});


describe('Majd’s Nov 20 asks: the mistake sound, and mistakes on a hidden page (Revisely Dev)', () => {
  const cue = jest.requireMock('../../../lib/reciteLive/mistakeCue') as { playCueSound: jest.Mock; playCueTap: jest.Mock };
  const { remember, resetMemoryForTests } = jest.requireActual('../../../lib/reciteMemory/store');
  const wrong = (w: number, id = `${w}:word:sound`) => ({ id, w, ayah: [27, 23], kind: 'word', heard: 'كذا', sure: 'clear' });
  beforeEach(() => {
    resetMemoryForTests();
    cue.playCueSound.mockClear();
    cue.playCueTap.mockClear();
  });

  it('[RECITE-15] a new mistake plays the sound and a tap at once; Not clear, a tajweed note and a mark sent again don’t', async () => {
    await startTake('check');
    await event({ type: 'mark', mark: wrong(UTIYAT) as never });
    expect(cue.playCueSound).toHaveBeenCalledTimes(1);
    // A red mark (a wrong word): red's sound.
    expect(cue.playCueSound).toHaveBeenLastCalledWith('word');
    expect(cue.playCueTap).toHaveBeenCalledTimes(1);
    // The same mark again (a resume), Not clear, and a tajweed note: nothing.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 750));
    });
    await event({ type: 'mark', mark: wrong(UTIYAT) as never });
    await event({ type: 'mark', mark: { id: 'n', w: A23 + 7, ayah: [27, 23], kind: 'harakat', sure: 'likely', slip: { expected: 'ٍ', heard: 'ٌّ' } } as never });
    await event({ type: 'mark', mark: { id: 'q', w: A23 + 8, ayah: [27, 23], kind: 'tajweed', rule: 'qalqalah', sure: 'clear' } as never });
    expect(cue.playCueSound).toHaveBeenCalledTimes(1);
    // A second mistake: its own sound.
    await event({ type: 'mark', mark: wrong(A23 + 9) as never });
    expect(cue.playCueSound).toHaveBeenCalledTimes(2);
    // An amber mark (a wrong haraka, heard clearly): amber's sound, not red's (Majd, Nov 27 2026: "different mistakes
    // should have different sounds like red vs yellow").
    await act(async () => {
      await new Promise((r) => setTimeout(r, 750));
    });
    await event({ type: 'mark', mark: { id: 'h', w: A23 + 10, ayah: [27, 23], kind: 'harakat', sure: 'clear', slip: { expected: 'ٍ', heard: 'ٌ' } } as never });
    expect(cue.playCueSound).toHaveBeenCalledTimes(3);
    expect(cue.playCueSound).toHaveBeenLastCalledWith('slip');
    expect(cue.playCueTap).toHaveBeenCalledTimes(3);
  });

  it('[RECITE-15] off in Settings → Recite: no sound and no tap; Recite alone (no marks) has none either', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true, mistakeSound: false });
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'ready', take: 't1', protocol: 6 });
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'mark', mark: wrong(UTIYAT) as never });
    expect(cue.playCueSound).not.toHaveBeenCalled();
    expect(cue.playCueTap).not.toHaveBeenCalled();
  });

  it('[RECITE-13] a take’s mark on a word still hidden: nothing during the take, behind its ink once shown, on its place after the take', async () => {
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-eye'));
    await event({ type: 'at', w: A23 + 2 });
    await event({ type: 'said', upTo: A23 + 1 });
    // A mark on a word the page still hides: during the take nothing is drawn on it (Majd's Dev take, Nov 22 2026).
    await event({ type: 'mark', mark: wrong(A23 + 6) as never });
    expect(screen.queryByTestId('cover-highlight-word')).toBeNull();
    expect(screen.queryByTestId('live-highlight-word')).toBeNull();
    // Once the word shows, its wash is behind its ink.
    await event({ type: 'said', upTo: A23 + 7 });
    expect(screen.getByTestId('live-highlight-word')).toBeTruthy();
    // After the take, hidden again: the page hides everything, the mark still on its word's place.
    await event({ type: 'at', w: A23 + 8 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 8, secs: 9, marks: [wrong(A23 + 6)], score: null } as never });
    fireEvent.press(screen.queryByTestId('recite-eye') ?? screen.getByTestId('reader-eye'));
    fireEvent.press(screen.queryByTestId('recite-eye') ?? screen.getByTestId('reader-eye'));
    expect(screen.getByTestId('cover-highlight-word')).toBeTruthy();
  });

  /**
   * The tests before this one leave takes listening. Their reader keeps each as an unfinished take when it goes
   * (RECITE-12), and writes it again with its recording 800 ms after that comes (useRememberTake's SETTLE_MS): on a slow
   * runner, into the next test's memory, after its reset, with that take's marks on page 379 (develop's CI, Nov 20 2026:
   * "Found multiple elements with testID: cover-past-word"). This lets those writes land, then starts Recite's memory
   * empty, on the phone too.
   */
  async function afterLeftTakes() {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2000));
    });
    resetMemoryForTests();
    await AsyncStorage.clear();
  }

  it('[RECITE-13] and the words Recite’s memory holds on the page, lighter, with no take and during one; not with Show past mistakes off', async () => {
    await afterLeftTakes();
    const [from, to] = words.pageRange(379);
    await remember('u1', {
      id: 'mem-1',
      kind: 'take',
      take: 'old',
      createdAt: Date.UTC(2026, 10, 14, 18),
      rev: Date.UTC(2026, 10, 14, 18),
      day: '2026-11-14',
      level: 'words',
      hidden: false,
      from,
      to: to - 1,
      secs: 60,
      mistakes: 1,
      tajweed: 0,
      unclear: 0,
      accuracy: 0.9,
      marks: [wrong(A23 + 12, 'old:word')],
      passed: [],
      recordingId: null,
    });
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    await flush();
    expect(screen.queryByTestId('cover-past-word')).toBeNull();
    fireEvent.press(screen.getByTestId('reader-eye'));
    await settle(() => expect(screen.getByTestId('cover-past-word')).toBeTruthy());
    // During a take, before the word is recited.
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'ready', take: 't1', protocol: 6 });
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    // During a take, nothing on a word still hidden, past mistakes included (Majd's Dev take, Nov 22 2026); once it
    // shows, its past mistake is a lighter wash behind its ink.
    expect(screen.queryByTestId('cover-past-word')).toBeNull();
    await event({ type: 'said', upTo: A23 + 12 });
    expect(screen.getByTestId('past-highlight-word')).toBeTruthy();
    // Show past mistakes off: none.
    await act(async () => setReciteCheckSettings('u1', { showPast: false }));
    expect(screen.queryByTestId('cover-past-word')).toBeNull();
    expect(screen.queryByTestId('past-highlight-word')).toBeNull();
  });
});

describe('Majd’s Nov 21 asks: Pause keeps the take, the score opens what it has found, a hidden page’s mistakes open (Revisely Dev)', () => {
  const { remember, resetMemoryForTests } = jest.requireActual('../../../lib/reciteMemory/store');
  const wrong = (w: number, id = `${w}:word:sound`) => ({ id, w, ayah: [27, 23], kind: 'word', heard: 'كذا', sure: 'clear' });
  const tapWord = (w: number) => {
    const { wordBox } = require('../../../lib/reciteLive/geometry');
    const b = wordBox(words, w);
    return act(async () => {
      mockPager.onTapPoint?.(379, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (r: { x0: number; y0: number; x1: number; y1: number }) => ({
        x: r.x0,
        y: r.y0 + 100,
        width: r.x1 - r.x0,
        height: r.y1 - r.y0,
      }));
    });
  };

  it('[RECITE-16] Pause asks the connection to hold the take open, Resume lets it go; no summary meanwhile', async () => {
    await startTake('check');
    await act(async () => fireEvent.press(screen.getByTestId('recite-pause')));
    expect(mockLive.sent).toContainEqual({ hold: true });
    expect(screen.queryByTestId('take-summary')).toBeNull();
    await act(async () => fireEvent.press(screen.getByTestId('recite-resume')));
    expect(mockLive.sent).toContainEqual({ hold: false });
    expect(screen.queryByTestId('take-summary')).toBeNull();
  });

  it('[RECITE-17] the score during a take opens what it has found so far, Done only, and the take goes on; after it, the summary again', async () => {
    const summaryVisible = () => screen.UNSAFE_getAllByType(Sheet).find((x) => x.props.testID === 'take-summary')?.props.visible;
    await startTake('check');
    await event({ type: 'said', upTo: A23 + 8 });
    await event({ type: 'mark', mark: wrong(A23 + 6) as never });
    fireEvent.press(screen.getByTestId('recite-score-tap'));
    await flush();
    expect(screen.getByTestId('take-summary')).toBeTruthy();
    expect(screen.getByTestId('take-summary-finding-word')).toBeTruthy();
    expect(screen.queryByTestId('take-summary-again')).toBeNull();
    expect(screen.queryByTestId('take-summary-more')).toBeNull();
    expect(mockLive.sent).not.toContainEqual(expect.objectContaining({ type: 'end' }));
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    // Asked to close (whether iOS has finished its animation and turn is the sheet's business, SHEET-1).
    expect(summaryVisible()).toBe(false);
    expect(screen.getByTestId('recite-stop')).toBeTruthy();
    // Stopped and answered: the summary; closed, the score opens it again.
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [wrong(A23 + 6) as never], score: null } });
    await openResult();
    expect(screen.getByTestId('take-summary-again')).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    // Asked to close (whether iOS has finished its animation and turn is the sheet's business, SHEET-1).
    expect(summaryVisible()).toBe(false);
    fireEvent.press(screen.getByTestId('recite-score-tap'));
    await flush();
    expect(screen.getByTestId('take-summary-again')).toBeTruthy();
  });

  it('[RECITE-13] a past mistake on a hidden page’s cover opens its card', async () => {
    // Earlier tests’ takes are written again 800 ms after their recording: let them land, then start empty.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2000));
    });
    resetMemoryForTests();
    await AsyncStorage.clear();
    const [from, to] = words.pageRange(379);
    await remember('u1', {
      id: 'mem-1',
      kind: 'take',
      take: 'old',
      createdAt: Date.UTC(2026, 10, 14, 18),
      rev: Date.UTC(2026, 10, 14, 18),
      day: '2026-11-14',
      level: 'words',
      hidden: false,
      from,
      to: to - 1,
      secs: 60,
      mistakes: 1,
      tajweed: 0,
      unclear: 0,
      accuracy: 0.9,
      marks: [wrong(A23 + 12, 'old:word')],
      passed: [],
      recordingId: null,
    });
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    await flush();
    fireEvent.press(screen.getByTestId('reader-eye'));
    await settle(() => expect(screen.getByTestId('cover-past-word')).toBeTruthy());
    await tapWord(A23 + 12);
    expect(screen.getByTestId('past-card-layer')).toBeTruthy();
  });
});

describe('a refused or failed microphone says so (Majd’s Android store build, Nov 22 2026: a tap did nothing)', () => {
  it('[RECITE-1] refused: "Microphone access is off" with Open Settings; failing to start: a short message', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const audio = jest.requireMock('expo-audio');
    audio.getRecordingPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    expect(alert).toHaveBeenCalledWith('Microphone access is off', expect.stringContaining('Settings'), expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string }[];
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Open Settings']);
    // Allowed, but the microphone can't start.
    alert.mockClear();
    audio.getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
    const mic = jest.requireMock('../../../lib/recite/micSource');
    mic.startMicStream.mockRejectedValueOnce(new Error('busy'));
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    expect(alert).toHaveBeenCalledWith('Couldn’t start the microphone. Try again.');
    alert.mockRestore();
  });
});

describe('the audio 4:1 (contract "ADPCM uplink", Nov 22 2026)', () => {
  it('[RECITE-5] Revisely Dev’s start frame asks to send the audio as ADPCM (the checker’s ready decides)', async () => {
    await startTake('check');
    expect(mockLive.start).toMatchObject({ audio: 'adpcm' });
  });
});

describe('after Stop, the summary is on its way, and Skip leaves the page as it was (Majd, Dec 7 2026; Nov 22 2026: "nothing pops up in my face at any time")', () => {
  const answer = () =>
    event({
      type: 'done',
      result: { v: 2, take: 't1', from: A23, to: A23 + 10, start: A23, secs: 12, marks: [{ id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'x' }] as never, score: null },
    });

  it('[RECITE-11] Revisely Dev: Stop says “Checking your recitation…” at once, and the same sheet becomes the summary', async () => {
    await startTake('check');
    await event({ type: 'said', upTo: A23 + 9 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    expect(screen.getByTestId('take-checking')).toBeTruthy();
    expect(screen.getByText('Checking your recitation…')).toBeTruthy();
    expect(screen.getByTestId('take-summary-skip')).toBeTruthy();
    expect(screen.queryByTestId('take-summary-mistakes')).toBeNull();
    await answer();
    await flush();
    expect(screen.queryByTestId('take-checking')).toBeNull();
    expect(screen.getByTestId('take-summary-mistakes')).toHaveTextContent('1 mistake');
  });

  it('[RECITE-11] Revisely Dev: Skip closes it; nothing opens by itself, the bar says “Summary ready”, and only a tap on it opens the summary', async () => {
    await startTake('check');
    await event({ type: 'said', upTo: A23 + 9 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    fireEvent.press(screen.getByTestId('take-summary-skip'));
    const sheet = () => screen.UNSAFE_getAllByType(Sheet).find((x) => x.props.testID === 'take-summary');
    expect(sheet()?.props.visible).toBe(false);
    // Going, it still says what it said: never the summary's insides for a moment. Checked before anything awaits: its
    // closing animation (180 ms of real time here) can end during an await on a slow runner, and the sheet's insides go
    // with it (CI, Dec 8 2026).
    expect(screen.getByTestId('take-checking')).toBeTruthy();
    expect(screen.queryByTestId('take-summary-mistakes')).toBeNull();
    await flush();
    await answer();
    await flush();
    expect(sheet()?.props.visible).toBe(false);
    const result = screen.getByTestId('recite-result');
    expect(result.props.accessibilityLabel).toBe('Summary ready. Show your recitation');
    fireEvent.press(result);
    await flush();
    expect(screen.getByTestId('take-summary-mistakes')).toHaveTextContent('1 mistake');
    // Seen: the bar's result is the take's own again.
    fireEvent.press(screen.getByTestId('take-summary-done'));
    await flush();
    expect(screen.getByTestId('recite-result').props.accessibilityLabel).toMatch(/^\d+(\.\d)?% · 1 mistake\. Show your recitation$/);
  });

  it('[RECITE-11] a take its checker never names (the phone’s engine) still has its summary and its result to tap', async () => {
    setReciteCheckSettings('u1', { noticeSeen: true, mode: 'recite', markMistakes: true });
    await open();
    fireEvent.press(screen.getByTestId('recite-mic'));
    await flush();
    await flush();
    await event({ type: 'ready', take: null, protocol: 6 });
    await event({ type: 'locked', w: A23, s: 27, a: 23 });
    await event({ type: 'said', upTo: A23 + 9 });
    fireEvent.press(screen.getByTestId('recite-stop'));
    await flush();
    fireEvent.press(screen.getByTestId('take-summary-skip'));
    await event({
      type: 'done',
      result: { v: 2, take: null, from: A23, to: A23 + 10, start: A23, secs: 12, marks: [{ id: 'a', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'x' }] as never, score: null },
    });
    await flush();
    fireEvent.press(screen.getByTestId('recite-result'));
    await flush();
    expect(screen.getByTestId('take-summary-mistakes')).toHaveTextContent('1 mistake');
  });

  it('[RECITE-11] with VoiceOver or TalkBack the result is said once, the microphone already off', async () => {
    const enabled = AccessibilityInfo.isScreenReaderEnabled as jest.Mock;
    enabled.mockImplementation(async () => true);
    const spoken = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    try {
      await startTake('recite');
      fireEvent.press(screen.getByTestId('recite-stop'));
      await answer();
      await flush();
      expect(spoken.mock.calls.map((c) => c[0]).filter((t) => t === 'Take done. Done')).toHaveLength(1);
      expect(screen.queryByTestId('take-summary')).toBeNull();
    } finally {
      enabled.mockImplementation(async () => false);
    }
  });

  it('the store app keeps today’s summary after Stop until the release', async () => {
    mockState.dev = false;
    try {
      await startTake('check');
      fireEvent.press(screen.getByTestId('recite-stop'));
      await answer();
      await flush();
      expect(screen.getByTestId('take-summary')).toBeTruthy();
      expect(screen.queryByTestId('recite-result')).toBeNull();
    } finally {
      mockState.dev = true;
    }
  });
});

describe('[RECITE-52] what’s running, at the take (Majd, Dec 10 2026: “idk if my fixes r in or not”)', () => {
  const { setRunningLineForTests, APP_FIXES } = jest.requireActual('../../../lib/reciteLive/whatsOn');
  afterEach(() => setRunningLineForTests(undefined));

  it('[RECITE-52] its first seconds say where it runs and the fixes on; a tap opens the list; then the words', async () => {
    setRunningLineForTests(true);
    await startTake('check');
    await flush();
    expect(screen.getByTestId('recite-note')).toBeTruthy();
    expect(screen.getByText(new RegExp(`^Listening.* · ${APP_FIXES.length} fixes on$`))).toBeTruthy();
    // A tap: the card over the bar, with the app update and each fix and its day.
    fireEvent.press(screen.getByTestId('recite-note'));
    const card = String(screen.getByTestId('recite-note-popup').findAll((n: { props: { children?: unknown } }) => typeof n.props.children === 'string').map((n: { props: { children: string } }) => n.props.children).join('\n'));
    expect(card).toContain('App update');
    expect(card).toContain('Your place goes back with you on a hidden page');
    expect(card).not.toMatch(/RECITE|ONDEV/);
    fireEvent.press(screen.getByTestId('recite-note'));
    // About 5 seconds (RUNNING_LINE_MS, a real timer), then the take's own lines.
    await settle(() => expect(screen.queryByTestId('recite-note')).toBeNull(), 20000);
    await event({ type: 'at', w: A23 + 3 });
    expect(screen.getByTestId('recite-words')).toBeTruthy();
  }, 40000);

  it('[RECITE-52] the store app says nothing of it', async () => {
    setRunningLineForTests(true);
    mockState.dev = false;
    await startTake('check');
    await flush();
    expect(screen.queryByText(/fixes on/)).toBeNull();
  });
});

describe('what friends asked, Nov 25 2026', () => {
  const amber = (id: string, w: number) =>
    event({ type: 'mark', mark: { id, w, ayah: [27, 23], kind: 'harakat', sure: 'clear', slip: { expected: 'ٍ', heard: 'ٌّ' } } });

  it('[RECITE-31] the first amber mark explains itself once, in the bar’s line, then the words come back; a red mark doesn’t, and it never comes again', async () => {
    await startTake('check');
    await event({ type: 'at', w: A23 + 3 });
    await event({ type: 'mark', mark: { id: 'r', w: UTIYAT, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false } });
    await flush();
    expect(screen.queryByTestId('recite-note')).toBeNull();
    await amber('h1', A23 + 7);
    await flush();
    expect(screen.getByTestId('recite-note')).toBeTruthy();
    expect(screen.getByText('Amber: a wrong haraka or letter, or not clear. Tap a mark to see.')).toBeTruthy();
    expect(screen.queryByTestId('recite-words')).toBeNull();
    // Kept on the account at once, so it's never shown again, even if the app closes now.
    const { parseReciteCheckSettings } = jest.requireActual('../../../lib/reciteCheck/settings');
    await settle(async () => expect(parseReciteCheckSettings(await AsyncStorage.getItem('@revisely_recite_check:v1:u1')).amberExplained).toBe(true));
    // About 6 seconds (AMBER_NOTE_MS, a real timer), then the words again. The wait leaves room for a loaded CI runner,
    // where this file runs about five times slower than on a laptop (it failed there with 9 s, Nov 26 2026).
    await settle(() => expect(screen.queryByTestId('recite-note')).toBeNull(), 20000);
    await event({ type: 'at', w: A23 + 9 });
    expect(screen.getByTestId('recite-words')).toBeTruthy();
    await amber('h2', A23 + 8);
    await flush();
    expect(screen.queryByTestId('recite-note')).toBeNull();
  }, 40000);

  const finishedTake = async () => {
    await startTake('check');
    fireEvent.press(screen.getByTestId('recite-stop'));
    await event({ type: 'done', result: { v: 2, take: 't1', from: A23, to: A23 + 10, secs: 12, marks: [], score: null, start: A23 } });
    await openResult();
    expect(screen.getByTestId('take-summary')).toBeTruthy();
  };

  it('[REVO-25] a finished take’s summary ends with “Ask Revo about this take”: it closes the summary and opens Revo with the take attached', async () => {
    mockRevo.present = true;
    await finishedTake();
    await settle(() => expect(screen.getByTestId('take-summary-ask-revo')).toBeTruthy());
    expect(screen.getByText('Ask Revo about this take')).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-ask-revo'));
    await flush();
    const { openRevo } = jest.requireMock('../../../lib/revo/open');
    expect(openRevo).toHaveBeenCalledWith({ attach: expect.objectContaining({ kind: 'reciteTake' }) });
    // The summary goes first (one modal at a time on iOS, SHEET-1); Revo's sheet takes its turn after it. Its closing
    // animation runs in real time: about 0.8 s here on a laptop, past 5 s on a loaded CI runner (#992's first run), so
    // this wait and the test get the room the amber test above has.
    await settle(() => expect(screen.queryByTestId('take-summary')).toBeNull(), 15000);
    // The reader itself stays free of Revo: no button of its own.
    expect(screen.queryByTestId('revo-button')).toBeNull();
  }, 20000);

  it('[REVO-25] with Revo off for the account, the summary has no Ask Revo', async () => {
    await finishedTake();
    expect(screen.queryByTestId('take-summary-ask-revo')).toBeNull();
  });
});
