// Stop always ends in the take's summary (BEHAVIOUR.md, RECITE-11). Majd's Dev take on the phone, Dec 7 2026: "i ended my
// 5min session and waited like 20seconds and the summary never came -- if it's supposed to take a while shouldn't we show
// some aesthetic loading screen or something so the users atleast know that a summary is about to be generated with an
// option to skip the summary and view it later somewhere?". The phone's engine gives a take no name, and the screen knew
// a take's summary only by that name: his bar had no result to tap, and nothing opened. Now Stop says "Checking your
// recitation…" at once, in the sheet that becomes the summary, with Skip; skipped, the bar says when it is ready, and
// the take's day in Activity opens it later (RMEM-8).
//
// The real session screen, reader and Activity in Revisely Dev, against the emulators (the real rules); the checker is a
// stand-in at its socket, as in reciteFirstWord.scenario, sending what the phone's engine sends: a `ready` with no take.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, readerStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

// Revisely Dev: the summary as RECITE-44 has it off: the store app's is on one page, Majd's pick.
jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn(), sendLabel: jest.fn() }));
/** `readyAtOnce`: ready in the tick the take starts, as the phone's engine can be ('connecting' is never drawn). */
const mockChecker: { start?: Record<string, unknown>; onEvent?: (e: LiveEvent) => void; readyAtOnce?: boolean } = {};
jest.mock('../../../src/lib/reciteLive/socket', () => ({
  ...jest.requireActual('../../../src/lib/reciteLive/socket'),
  socketFeed: () => (start: Record<string, unknown>, handlers: { onEvent: (e: LiveEvent) => void }) => {
    mockChecker.start = start;
    mockChecker.onEvent = handlers.onEvent;
    if (mockChecker.readyAtOnce) handlers.onEvent({ type: 'ready', take: null, protocol: 10 } as LiveEvent);
    return { sendAudio: () => undefined, send: () => undefined, close: () => undefined, audioClip: () => new Int16Array(0) };
  },
}));

const say = (app: OpenApp, e: LiveEvent) =>
  app.act(async () => {
    const { parseEvent } = app.mods.require('src/lib/reciteLive/contract');
    const read = parseEvent(JSON.stringify(e.type === 'score' ? { type: 'score', ...e.score } : e));
    if (!read) throw new Error(`the app couldn't read ${e.type}`);
    mockChecker.onEvent?.(read);
  });
const hidden = { includeHiddenElements: true };
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;

async function press(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryAllByTestId(testID, hidden).length > 0, testID);
  const el = app.screen.getAllByTestId(testID, hidden)[0];
  await app.act(async () => {
    fireEvent.press(el);
  });
  await app.idle(50);
}

const shows = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID, hidden).length > 0;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.getAllByTestId(testID, hidden)[0];
  const kids = (el.props.children ?? el.children) as unknown;
  return Array.isArray(kids) ? kids.join('') : String(kids);
};

/** What VoiceOver reads (the bar's result: its words as drawn may be the short form). */
const label = (app: OpenApp, testID: string) => String(app.screen.getAllByTestId(testID, hidden)[0].props.accessibilityLabel);

/**
 * A tester with Mark mistakes, in a session at Al-Fatihah with the microphone on: the take started, nothing said yet.
 * `onePage`: Settings › Testing › Summary on one page on (RECITE-44).
 */
async function takeStarted(when: string, { onePage = false }: { onePage?: boolean } = {}): Promise<{ app: OpenApp; first: number }> {
  delete mockChecker.start;
  setZone(ZONES.kolkata);
  setNow(`${when} 20:00`);
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow(`${when} 21:00`);
  const app = await phone.open(readerStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, ...(onePage ? { summaryPage: true } : {}) });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await press(app, 'recite-mic');
  await app.until(() => mockChecker.start != null, 'the take to start');
  // As the phone's engine starts a take: no name for it.
  const first = fixture.quranWords().verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: null, protocol: 10 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 9 });
  return { app, first };
}

/** Al-Fatihah 1 to 3 with one wrong word, as the engine ends a take: no name for it either. */
const wrong = (first: number): Mark => ({ id: 'c', w: first + 5, ayah: [1, 2], kind: 'word', detail: 'lookalike', sure: 'clear', heard: 'لِلَّهِ', heardExact: true });
const done = (first: number): LiveEvent => ({
  type: 'done',
  result: { v: 2, take: null, from: first, to: first + 10, secs: 20, marks: [wrong(first)], score: { reached: 10, mistakes: 1, tajweed: 0, unclear: 0, accuracy: 0.9 }, start: first },
});

it('[RECITE-11] a take its checker gives no name (as the phone’s engine): Stop says “Checking your recitation…” at once, and that sheet becomes its summary', async () => {
  const { app, first } = await takeStarted('2026-12-07');
  await press(app, 'recite-stop');
  // At once, before any answer: the summary's sheet, checking, with Skip.
  await app.until(() => shows(app, 'take-checking'), 'the checking sheet');
  expect(text(app, 'take-checking-title')).toBe('Checking your recitation…');
  expect(text(app, 'take-checking-sub')).toBe('Your summary opens here in a few seconds.');
  expect(shows(app, 'take-summary-skip')).toBe(true);
  expect(text(app, 'take-checking-later')).toBe('It waits in the bar, and in today’s Recited.');
  expect(shows(app, 'take-summary-mistakes')).toBe(false);

  // The answer: the same sheet is the summary now.
  await say(app, done(first));
  await app.until(() => shows(app, 'take-summary-mistakes'), 'the summary in the checking sheet’s place');
  expect(shows(app, 'take-checking')).toBe(false);
  expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
  expect(app.screen.getAllByTestId('take-summary-finding-word', hidden)).toHaveLength(1);

  // Done: the bar's result, a tap on it opens the summary again (it never had one to tap before).
  await press(app, 'take-summary-done');
  await app.until(() => !shows(app, 'take-summary-mistakes'), 'the summary closed');
  expect(label(app, 'recite-result')).toMatch(/^\d+(\.\d)?% · 1 mistake\. Show your recitation$/);
  await press(app, 'recite-result');
  await app.until(() => shows(app, 'take-summary-mistakes'), 'the summary from the bar');
  await app.close();
});

it('[RECITE-11] [RMEM-8] Skip: the sheet goes, nothing opens by itself, the bar says “Summary ready” and opens it; closed, the take’s day in Activity opens it again', async () => {
  const { app, first } = await takeStarted('2026-12-08');
  await press(app, 'recite-stop');
  await app.until(() => shows(app, 'take-checking'), 'the checking sheet');
  await press(app, 'take-summary-skip');
  await app.until(() => !shows(app, 'take-summary'), 'the sheet gone');

  // The answer comes: nothing opens; the bar says so plainly, and a tap opens the summary.
  await say(app, done(first));
  await app.until(() => shows(app, 'recite-result'), 'the result in the bar');
  await app.idle(300);
  expect(shows(app, 'take-summary')).toBe(false);
  expect(label(app, 'recite-result')).toBe('Summary ready. Show your recitation');
  await press(app, 'recite-result');
  await app.until(() => shows(app, 'take-summary-mistakes'), 'the summary from the bar');
  expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
  await press(app, 'take-summary-done');
  // Opened once, the bar's result is the take's own again.
  await app.until(() => !shows(app, 'take-summary-mistakes'), 'the summary closed');
  expect(label(app, 'recite-result')).toMatch(/^\d+(\.\d)?% · 1 mistake\. Show your recitation$/);

  // The take closed: its summary is still there, from its day's Recited (its card on its page, RMEM-8).
  await press(app, 'recite-close');
  await app.until(() => !shows(app, 'recite-bar'), 'the take closed');
  await app.untilSynced();
  await app.act(() => nav(app).current.navigate('ActivityDay', { date: '2026-12-08' }));
  await press(app, 'activity-take-head');
  await app.until(() => nav(app).current.getCurrentRoute()?.name === 'QuranReader', 'the reader');
  await app.until(() => shows(app, 'shown-take-bar'), 'the take on its page');
  await press(app, 'shown-take-open');
  await app.until(() => shows(app, 'take-summary-mistakes'), 'the take’s summary, later');
  expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
  await app.close();
});

it('[RECITE-11] no answer at all: the checking sheet still becomes the summary, of what the take found, never a screen that waits on', async () => {
  const { app, first } = await takeStarted('2026-12-09');
  // The app's own copy (each phone loads its modules apart).
  const loaded = app.mods.require<{ setStopBudgetForTests: (ms?: number) => void }>('src/components/reciteLive/useLiveRecitation');
  loaded.setStopBudgetForTests(400);
  try {
    await say(app, { type: 'mark', mark: wrong(first) });
    await press(app, 'recite-stop');
    await app.until(() => shows(app, 'take-checking'), 'the checking sheet');
    await app.until(() => shows(app, 'take-summary-unfinished'), 'the summary of what the take found');
    expect(shows(app, 'take-checking')).toBe(false);
    expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
  } finally {
    loaded.setStopBudgetForTests();
  }
  await app.close();
});

/** A second wrong word, in the end of the take its unfinished summary hadn't checked. */
const late = (first: number): Mark => ({ id: 'd', w: first + 8, ayah: [1, 3], kind: 'word', detail: 'lookalike', sure: 'clear', heard: 'الرَّحِيمِ', heardExact: true });
const doneLate = (first: number): LiveEvent => ({
  type: 'done',
  result: { v: 2, take: null, from: first, to: first + 10, secs: 20, marks: [wrong(first), late(first)], score: { reached: 10, mistakes: 2, tajweed: 0, unclear: 0, accuracy: 0.8 }, start: first },
});

/** Stop with no answer in time: the summary of what the take found (one wrong word), its end not checked. */
async function unfinishedSummary(app: OpenApp, first: number): Promise<void> {
  const loaded = app.mods.require<{ setStopBudgetForTests: (ms?: number) => void }>('src/components/reciteLive/useLiveRecitation');
  loaded.setStopBudgetForTests(400);
  try {
    await say(app, { type: 'mark', mark: wrong(first) });
    await press(app, 'recite-stop');
    await app.until(() => shows(app, 'take-summary-unfinished'), 'the summary of what the take found');
  } finally {
    loaded.setStopBudgetForTests();
  }
  expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
}

/** The checker's late answer: another wrong word as it decides it, its score, then its final answer with both. */
async function lateAnswer(app: OpenApp, first: number): Promise<void> {
  await say(app, { type: 'mark', mark: late(first) });
  await say(app, { type: 'score', score: { reached: 10, mistakes: 2, tajweed: 0, unclear: 0, accuracy: 0.8 } });
  await say(app, doneLate(first));
  await app.idle(300);
}

/** The findings the summary shows: rows, or on one page the strip's dots (one shown at a time, a stepper past one). */
const findings = (app: OpenApp, onePage: boolean) =>
  onePage ? app.screen.queryAllByTestId(/^take-summary-strip-dot/, hidden).length : app.screen.queryAllByTestId('take-summary-finding-word', hidden).length;

// Majd, Nov 30 2026: "a word marked wrong then gets corrected on its own later shows as a leak and fosters distrust to the
// user". A take's summary that showed what it found, unfinished, was replaced by the checker's late answer while he read it.
it.each([
  ['the summary as before', false],
  ['the summary on one page (RECITE-44)', true],
])('[RECITE-11] [RECITE-44] a late final answer never changes the summary while it shows; opened again from the bar, it is the answered take (%s)', async (_, onePage) => {
  const { app, first } = await takeStarted(onePage ? '2026-12-11' : '2026-12-10', { onePage });
  await unfinishedSummary(app, first);
  expect(findings(app, onePage)).toBe(1);
  // On one page the head is two lines at most: the take's findings, then its notes, unfinished among them (RECITE-44).
  if (onePage) {
    expect(text(app, 'take-summary-line')).toBe('1 wrong word');
    expect(shows(app, 'take-summary-notes')).toBe(true);
  }

  // The late answer, while the summary shows: nothing on the screen changes, and nothing says it came.
  await lateAnswer(app, first);
  expect(shows(app, 'take-summary-unfinished')).toBe(true);
  expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
  expect(findings(app, onePage)).toBe(1);
  if (onePage) expect(shows(app, 'take-summary-step')).toBe(false);

  // Done: the bar says what the summary said.
  await press(app, 'take-summary-done');
  await app.until(() => !shows(app, 'take-summary-mistakes'), 'the summary closed');
  expect(label(app, 'recite-result')).toMatch(/ · 1 mistake\. Show your recitation$/);

  // Opened again: the answered take, its end checked, both wrong words.
  await press(app, 'recite-result');
  await app.until(() => shows(app, 'take-summary-mistakes'), 'the summary from the bar');
  expect(shows(app, 'take-summary-unfinished')).toBe(false);
  expect(text(app, 'take-summary-mistakes')).toBe('2 mistakes');
  expect(findings(app, onePage)).toBe(2);
  if (onePage) expect(text(app, 'take-summary-step')).toBe('1 of 2');
  await app.close();
});

it('[RECITE-11] [RMEM-8] the late answer is kept at once: the take closed without opening its summary again, its day’s Recited opens the answered take', async () => {
  const { app, first } = await takeStarted('2026-12-12');
  await unfinishedSummary(app, first);
  await lateAnswer(app, first);
  expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
  await press(app, 'take-summary-done');
  await app.until(() => !shows(app, 'take-summary-mistakes'), 'the summary closed');

  await press(app, 'recite-close');
  await app.until(() => !shows(app, 'recite-bar'), 'the take closed');
  await app.untilSynced();
  await app.act(() => nav(app).current.navigate('ActivityDay', { date: '2026-12-12' }));
  await press(app, 'activity-take-head');
  await app.until(() => nav(app).current.getCurrentRoute()?.name === 'QuranReader', 'the reader');
  await app.until(() => shows(app, 'shown-take-bar'), 'the take on its page');
  await press(app, 'shown-take-open');
  await app.until(() => shows(app, 'take-summary-mistakes'), 'the take’s summary, later');
  expect(text(app, 'take-summary-mistakes')).toBe('2 mistakes');
  expect(shows(app, 'take-summary-unfinished')).toBe(false);
  await app.close();
});

it('[RECITE-11] a take the phone’s engine is ready for in the render it starts in: its “Checking your recitation…” still becomes its summary', async () => {
  // Majd's Dev take in a session, Dec 11 2026: "it's stuck on this page and clicking skip doesn't do anything". The take
  // before had ended with its summary, and this one was listening by its first render, so it was taken for that one.
  const { app, first } = await takeStarted('2026-12-13');
  await press(app, 'recite-stop');
  await say(app, done(first));
  await app.until(() => shows(app, 'take-summary-mistakes'), 'the first take’s summary');
  await press(app, 'take-summary-done');
  await press(app, 'recite-close');
  await app.until(() => shows(app, 'recite-mic'), 'the mic again');

  // The next take, ready at once.
  mockChecker.readyAtOnce = true;
  delete mockChecker.start;
  await press(app, 'recite-mic');
  await app.until(() => mockChecker.start != null, 'the next take to start');
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 9 });
  await press(app, 'recite-stop');
  await app.until(() => shows(app, 'take-checking'), 'Checking your recitation…');
  await say(app, done(first));
  await app.until(() => !shows(app, 'take-checking'), 'the checking to become its summary');
  expect(text(app, 'take-summary-mistakes')).toBe('1 mistake');
  mockChecker.readyAtOnce = false;
  await app.close();
});
