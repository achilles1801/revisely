// One clock on screen (BEHAVIOUR.md SESS-15; Majd, Dec 7 2026: "I was revising, and initially I just put the timer on because I
// wanted to time it, and then like part way through I was like, actually I kind of want to record, so I kind of just left the
// timer on instead of recording, and now there's like essentially 2 timers going on"). His screenshot: a revision, the bar with the
// recording's "9:06" beside the timer's "9:51". The real reader and revision session in Revisely Dev, the app's own timer and
// recorder (the phone's microphone stood in: it records nothing), against the emulators.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { Home, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

// The microphone: allowed, and a recorder that takes each stretch as the phone's does, with nothing in it. It says it is
// recording from record() to stop(): the app pauses a recording whose recorder says otherwise for two seconds (an
// interruption, useVoiceRecorder), which a slow runner reached (CI, Dec 7 2026).
jest.mock('expo-audio', () => {
  let recording = false;
  const recorder = {
    uri: 'file:///cache/one-clock.m4a',
    prepareToRecordAsync: async () => undefined,
    record: () => {
      recording = true;
    },
    stop: async () => {
      recording = false;
    },
    getStatus: () => ({ isRecording: recording, metering: -160, durationMillis: 0, canRecord: true }),
  };
  return {
    AudioQuality: { MIN: 0, LOW: 32, MEDIUM: 64, HIGH: 96, MAX: 127 },
    IOSOutputFormat: { MPEG4AAC: 'aac ' },
    useAudioRecorder: () => recorder,
    getRecordingPermissionsAsync: async () => ({ granted: true, canAskAgain: true }),
    requestRecordingPermissionsAsync: async () => ({ granted: true }),
    setAudioModeAsync: async () => undefined,
    setIsAudioActiveAsync: async () => undefined,
    createAudioPlayer: () => ({ replace() {}, play() {}, pause() {}, remove() {}, addListener: () => ({ remove() {} }) }),
  };
});
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));

const DAY = '2026-12-07';

/** Home, the reader and a revision session, with the app's timer kept for the test to start as its chip does. */
function stack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider, useReadingTimer } = req<any>('src/context/ReadingTimerContext');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  const Timer = () => {
    (nav as any).timer = useReadingTimer();
    return null;
  };
  return h(
    ReadingTimerProvider,
    null,
    h(Timer),
    h(
      NavigationContainer,
      { ref: (r: unknown) => (nav.navigation.current = r) },
      h(
        Stack.Navigator,
        { screenOptions: { headerShown: false, animation: 'none' } },
        h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default }),
        h(Stack.Screen, { name: 'QuranReader', component: req<any>('src/screens/read/QuranReaderScreen').default }),
        h(Stack.Screen, { name: 'ActiveRevision', component: req<any>('src/screens/revision/ActiveRevisionScreen').default }),
        ...['Settings', 'Activity', 'ActivityDay', 'Memorization', 'PlanEdit', 'ActivityAll'].map((name) => h(Stack.Screen, { key: name, name, component: Elsewhere })),
      ),
    ),
  );
}

// Home's top bar has a timer chip of its own: the last one is the screen in front's.
const all = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID, { includeHiddenElements: true });
const has = (app: OpenApp, testID: string) => all(app, testID).length > 0;
const text = (app: OpenApp, testID: string) => {
  const el = all(app, testID).at(-1);
  return el ? flatText(el) : null;
};
/** A control in the screen's bar, as a user reaches it: the controls hide while reading, and a tap on the page brings them back. */
async function press(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  if (app.screen.queryAllByTestId(testID).length === 0) {
    await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getAllByLabelText('The page').at(-1)!));
    await app.idle(50);
  }
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getAllByTestId(testID).at(-1)!));
  await app.idle(50);
}
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
const timer = (app: OpenApp) => app.mods.require<{ timer: any }>('./navRef').timer;

/** The times running on screen: the timer's clock (in the screen's bar) and the recording's own. */
function clocks(app: OpenApp): string[] {
  const out: string[] = [];
  const t = text(app, 'timer-chip-clock');
  if (t) out.push(`timer ${t}`);
  for (const id of ['recorder-time', 'record-pill-time']) {
    const r = text(app, id);
    if (r) out.push(`recording ${r}`);
  }
  return out;
}

async function open(oneClock: boolean): Promise<OpenApp> {
  setZone(ZONES.chicago);
  setNow(`${DAY} 08:00`);
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = setup.uid;
  await setup.untilSynced();
  await setup.close();
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${DAY} 09:00`);
  const app = await phone.open(stack);
  // Revisely Dev's one clock (lib/release/oneClock), or the App Store app's two.
  app.mods.require<typeof import('../../../src/lib/release/oneClock')>('src/lib/release/oneClock').setOneClockForTests(oneClock);
  await new Home(app).ready();
  return app;
}

async function inReader(app: OpenApp): Promise<void> {
  await app.act(async () => nav(app).navigate('QuranReader', { pageNumber: 12 }));
  await app.until(() => has(app, 'player-capsule'), 'the reader');
}

it('[SESS-15] the timer, then a recording: one clock, the timer’s; the recording says it is recording, with its pause and stop, and paused keeps its mic and stop', async () => {
  const app = await open(true);
  await inReader(app);
  await app.act(async () => timer(app).start('stopwatch', null));
  await app.until(() => has(app, 'timer-chip-running'), 'the timer running');
  setNow(`${DAY} 09:09`);
  await app.idle(1100);

  await press(app, 'record-start');
  await app.until(() => has(app, 'record-pill-recording'), 'the recording');
  setNow(`${DAY} 09:10`);
  await app.idle(1100);
  // One time on screen: the timer's 10 minutes. The recording: its red dot, "Recording", its pause and stop.
  expect(clocks(app)).toEqual(['timer 10:00']);
  expect(text(app, 'recorder-recording')).toBe('Recording');
  for (const id of ['recorder-dot', 'record-toggle', 'record-stop']) expect({ id, shown: has(app, id) }).toEqual({ id, shown: true });

  // Paused: the recording waits beside the timer, its mic and stop, still no time of its own.
  await press(app, 'record-toggle');
  await app.until(() => has(app, 'record-pill-paused'), 'the recording paused');
  expect(clocks(app)).toEqual(['timer 10:00']);
  for (const id of ['record-toggle', 'record-stop']) expect({ id, shown: has(app, id) }).toEqual({ id, shown: true });
  await app.close();
});

it('[SESS-15] a recording, then the timer: the recording’s time is the clock until the timer starts, then the timer’s alone', async () => {
  const app = await open(true);
  await inReader(app);
  await press(app, 'record-start');
  await app.until(() => has(app, 'record-pill-recording'), 'the recording');
  setNow(`${DAY} 09:03`);
  await app.idle(600);
  // No timer: the recording's own time is the clock.
  expect(clocks(app)).toEqual(['recording 3:00']);
  expect(has(app, 'recorder-recording')).toBe(false);

  await app.act(async () => timer(app).start('stopwatch', null));
  await app.until(() => has(app, 'timer-chip-running'), 'the timer running');
  setNow(`${DAY} 09:05`);
  // Past the two seconds after which a recorder that stopped by itself would pause it (useVoiceRecorder): still recording.
  await app.idle(2500);
  expect(has(app, 'record-pill-recording')).toBe(true);
  expect(clocks(app)).toEqual(['timer 2:00']);
  expect(text(app, 'recorder-recording')).toBe('Recording');
  await app.close();
});

it('[SESS-15] a revision session, as in Majd’s screenshot: the timer, then a recording, paused: one clock', async () => {
  const app = await open(true);
  const session = await new Home(app).startSession();
  await session.ready();
  await app.act(async () => timer(app).start('stopwatch', null));
  await app.until(() => has(app, 'timer-chip-running'), 'the timer running');
  setNow(`${DAY} 09:01`);
  await press(app, 'record-start');
  await app.until(() => has(app, 'record-pill-recording'), 'the recording');
  setNow(`${DAY} 09:09`);
  await app.idle(1100);
  expect(clocks(app)).toEqual(['timer 9:00']);
  expect(text(app, 'recorder-recording')).toBe('Recording');
  await press(app, 'record-toggle');
  await app.until(() => has(app, 'record-pill-paused'), 'the recording paused');
  expect(clocks(app)).toEqual(['timer 9:00']);
  await app.close();
});

it('[SESS-15] the App Store app, until it ships: the recording’s time beside the timer’s, as before', async () => {
  const app = await open(false);
  await inReader(app);
  await app.act(async () => timer(app).start('stopwatch', null));
  await app.until(() => has(app, 'timer-chip-running'), 'the timer running');
  await press(app, 'record-start');
  await app.until(() => has(app, 'record-pill-recording'), 'the recording');
  setNow(`${DAY} 09:02`);
  await app.idle(1100);
  expect(clocks(app)).toEqual(['timer 2:00', 'recording 2:00']);
  await app.close();
});
