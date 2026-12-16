// What a reciter sees in a take's first seconds (BEHAVIOUR.md RECITE-50, Revisely Dev): a take's record keeps how long from
// the mic tapped until the microphone was on, the bar said "Listening…", the page showed where they were, the bar named a
// word and the place locked, numbers only (the orchestrator, Dec 9 2026). The real session screen, opened from Home, against
// the emulators (the real rules: the record must be allowed with them); the checker is a stand-in at its socket.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { listServerDocs, setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

// Revisely Dev: a take's first moments are a tester's diagnostic (RECITE-50, Revisely Dev); the store app keeps none.
jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));
const mockChecker: { start?: Record<string, unknown>; onEvent?: (e: LiveEvent) => void } = {};
jest.mock('../../../src/lib/reciteLive/socket', () => ({
  ...jest.requireActual('../../../src/lib/reciteLive/socket'),
  socketFeed: () => (start: Record<string, unknown>, handlers: { onEvent: (e: LiveEvent) => void }) => {
    mockChecker.start = start;
    mockChecker.onEvent = handlers.onEvent;
    return { sendAudio: () => undefined, send: () => undefined, close: () => undefined, audioClip: () => new Int16Array(0) };
  },
}));

const hidden = { includeHiddenElements: true };
const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));
const shows = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID, hidden).length > 0;
async function press(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => shows(app, testID), testID);
  await app.act(async () => {
    fireEvent.press(app.screen.getAllByTestId(testID, hidden)[0]);
  });
  await app.idle(50);
}

it('[RECITE-50] a take’s record keeps how long its first moments took: the microphone, Listening…, the page, the bar’s first word, the place locked', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-09 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-09 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const words = fixture.quranWords();
  const first = words.verseFirstWord(1, 1);

  await session.tapPage();
  await app.until(() => shows(app, 'recite-mic-badge-check'), 'the mic to mark mistakes');
  const tapped = performance.now();
  await press(app, 'recite-mic');
  await app.until(() => mockChecker.start != null, 'the take to start');
  // The checker a moment later, then its guess at where they are, then sure, then their words.
  await app.idle(300);
  await say(app, { type: 'ready', take: 'st1', protocol: 9 });
  await app.idle(300);
  await say(app, { type: 'guess', w: first + 1 });
  await app.idle(300);
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 3 });
  await app.until(() => shows(app, 'recite-word-said') || shows(app, 'recite-word-current'), 'a word in the bar');
  const seen = performance.now() - tapped;
  await say(app, { type: 'at', w: first + 9 });
  await press(app, 'recite-stop');
  const wrong: Mark = { id: 'c', w: first + 5, ayah: [1, 2], kind: 'word', detail: 'lookalike', sure: 'clear', heard: 'لِلَّهِ', heardExact: true };
  await say(app, { type: 'done', result: { v: 2, take: 'st1', from: first, to: first + 10, secs: 20, marks: [wrong], score: { reached: 10, mistakes: 1, tajweed: 0, unclear: 0, accuracy: 0.9 }, start: first } });
  // Its answer: in the summary, or the bar's result; closed, the take is written.
  await app.until(() => shows(app, 'take-summary-mistakes') || shows(app, 'recite-result'), 'the take’s answer');
  if (shows(app, 'take-summary-done')) {
    await press(app, 'take-summary-done');
    await app.until(() => !shows(app, 'take-summary-mistakes'), 'the summary closed');
  }
  await press(app, 'recite-close');
  await app.until(() => !shows(app, 'recite-bar'), 'the take closed');
  await app.untilSynced();

  const [kept] = (await listServerDocs(`users/${setup.uid}/reciteTakes`)).filter((d) => d.kind === 'take');
  const starts = kept.starts as Record<string, number>;
  // The five moments, whole milliseconds, nothing else.
  expect(Object.keys(starts).sort()).toEqual(['cursor', 'listening', 'locked', 'mic', 'word']);
  for (const v of Object.values(starts)) expect(Number.isInteger(v) && v >= 0).toBe(true);
  // In the order they came: the checker 300 ms after the microphone, its guess on the page 300 ms later, then sure.
  expect(starts.listening).toBeGreaterThanOrEqual(starts.mic + 250);
  expect(starts.cursor).toBeGreaterThanOrEqual(starts.listening + 250);
  expect(starts.locked).toBeGreaterThanOrEqual(starts.cursor + 250);
  expect(starts.word).toBeGreaterThanOrEqual(starts.locked);
  expect(starts.word).toBeLessThanOrEqual(seen + 100);
  // And how well the screen kept up: whole numbers only, the checker's events counted (heartbeats aside), every one drawn.
  const screen = kept.screen as Record<string, number>;
  for (const k of Object.keys(screen)) expect(['applyAvg', 'applyMax', 'stallMax', 'stalls', 'events', 'lagMax']).toContain(k);
  for (const v of Object.values(screen)) expect(Number.isInteger(v) && v >= 0).toBe(true);
  expect(screen.events).toBeGreaterThan(0);
  expect(screen.applyMax).toBeGreaterThanOrEqual(screen.applyAvg);
  await app.close();
});
