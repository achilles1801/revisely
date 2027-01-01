// A word said wrong and then said right straight away is a mistake (BEHAVIOUR.md, RECITE-33; Majd, Dec 9 2026: "i think
// tarteel keeps it as a mistake even if the user goes back in the same take to correct themselves so we should just do
// that"). A checker says so either way: the same mark again with `corrected`, or the mark taken back (`unmark`). The real
// session screen, opened from Home, in Revisely Dev (the live check's gate: the Dev app, a tester, the microphone stream)
// and in the store app, which lets a take-back go as before (lib/release/fixedStaysMistake), against the emulators.
// The checker is a stand-in at its socket (lib/reciteLive/socket), the outermost edge of an outside service: what it
// sends goes through the app's own reading of it (parseEvent), as a message off the wire does.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

let mockDev = true;
jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => mockDev }));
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

const say = (app: OpenApp, e: LiveEvent) =>
  app.act(async () => {
    const { parseEvent } = app.mods.require('src/lib/reciteLive/contract');
    const read = parseEvent(JSON.stringify(e.type === 'score' ? { type: 'score', ...e.score } : e));
    if (!read) throw new Error(`the app couldn't read ${e.type}`);
    mockChecker.onEvent?.(read);
  });
const pillText = (app: OpenApp) => {
  const p = app.screen.queryByTestId('recite-score', { includeHiddenElements: true });
  return p ? String(app.mods.rtl.within(p).queryAllByText(/./)[0]?.props.children) : null;
};
const plain = (x: unknown) => String(Array.isArray(x) ? x.join('') : x).replace(/[ ‑⁨⁩]/g, (c) => (c === ' ' ? ' ' : c === '‑' ? '-' : ''));

/** A session reciting Al-Fatihah with its second word said as another word: the mark on the page, red and counted. */
async function saidWrong() {
  delete mockChecker.start;
  setZone(ZONES.kolkata);
  setNow('2026-11-27 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  // It has Mark mistakes: Premium, as Revisely Dev's Get Premium gives it (written by the server, never the app).
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-11-27 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();
  const mic = () => app.screen.getByTestId('recite-mic', { includeHiddenElements: true });

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic') != null, 'the mic in the controls');
  // The mic's badge: the phone has heard that the account has Premium. In the store app a tap before it starts a take with no
  // marks (RECITE-38), and there this screen is the first to ask (in Revisely Dev, Home has).
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await app.act(async () => {
    fireEvent.press(mic());
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  expect(mockChecker.start).toMatchObject({ follow: false });

  // Al-Fatihah 1: its second word said as another word. A mistake, red, counted.
  const first = words.verseFirstWord(1, 1);
  const wrong: Mark = { id: 'c', w: first + 1, ayah: [1, 1], kind: 'word', detail: 'lookalike', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true };
  await say(app, { type: 'ready', take: 't1', protocol: 10 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 3 });
  await say(app, { type: 'mark', mark: wrong });
  await say(app, { type: 'score', score: { reached: 4, mistakes: 1, tajweed: 0, unclear: 0, corrected: 0, accuracy: 0.75 } });
  const target = () => app.screen.getByTestId('live-mark-word', { includeHiddenElements: true });
  await app.until(() => app.screen.queryByTestId('live-mark-word', { includeHiddenElements: true }) != null, 'the mark on the page');
  expect(target().props.accessibilityLabel).toBe(`Wrong word, ${words.uthmani(first + 1)}`);
  expect(app.screen.queryByTestId('live-highlight-word', { includeHiddenElements: true })).toBeTruthy();
  return { app, setup, words, first, wrong, target, fireEvent };
}

afterEach(() => {
  mockDev = true;
});

it('[RECITE-33] in Revisely Dev a word said wrong, then right straight away, stays a mistake: red, counted, in the summary, kept and remembered', async () => {
  const { app, setup, words, first, wrong, target, fireEvent } = await saidWrong();
  // The bar's score with that one mistake (its accuracy, as tests show it): it stays so while the word stays a mistake.
  await app.until(() => pillText(app) != null, 'the score in the bar');
  const one = pillText(app);
  expect(one).not.toBe('100%');

  // They went back and said it right. A checker that shows corrected words sends the same mark again, corrected, and
  // counts it apart: still the wrong word it was, red, one mark, one mistake.
  await say(app, { type: 'mark', mark: { ...wrong, corrected: true } });
  await say(app, { type: 'score', score: { reached: 4, mistakes: 0, tajweed: 0, unclear: 0, corrected: 1, accuracy: 1 } });
  await app.idle(50);
  expect(app.screen.queryByTestId('live-highlight-corrected', { includeHiddenElements: true })).toBeNull();
  expect(app.screen.queryByTestId('live-highlight-word', { includeHiddenElements: true })).toBeTruthy();
  expect(app.screen.queryAllByTestId(/^live-mark-/, { includeHiddenElements: true })).toHaveLength(1);
  expect(target().props.accessibilityLabel).toBe(`Wrong word, ${words.uthmani(first + 1)}`);
  expect(pillText(app)).toBe(one);

  // One that doesn't takes the mark back, and its scores leave it out from then on: it stays, and counts.
  await say(app, { type: 'unmark', id: 'c', why: 'corrected' });
  await say(app, { type: 'at', w: first + 5 });
  await say(app, { type: 'score', score: { reached: 6, mistakes: 0, tajweed: 0, unclear: 0, accuracy: 1 } });
  await app.idle(50);
  expect(app.screen.queryByTestId('live-highlight-word', { includeHiddenElements: true })).toBeTruthy();
  expect(target().props.accessibilityLabel).toBe(`Wrong word, ${words.uthmani(first + 1)}`);
  expect(pillText(app)).toBe(one);

  // The end: its final answer leaves it out too. The summary has one mistake, a wrong word.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-stop'));
  });
  await say(app, {
    type: 'done',
    result: { v: 2, take: 't1', from: first, to: first + 7, secs: 20, marks: [], score: { reached: 7, mistakes: 0, tajweed: 0, unclear: 0, accuracy: 1 }, start: first },
  });
  await app.until(() => app.screen.queryByTestId('recite-result') != null, 'the take’s result in the bar');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-result'));
  });
  await app.until(() => app.screen.queryByTestId('take-summary-mistakes') != null, 'the summary');
  expect(plain(app.screen.getByTestId('take-summary-mistakes').props.children)).toBe('1 mistake');
  expect(app.screen.queryByText(/corrected/i)).toBeNull();
  expect(plain(app.screen.getByTestId('take-summary-finding-title').props.children)).toMatch(/^Wrong word · /);
  expect(app.screen.getByTestId('take-summary-swatch-word')).toBeTruthy();

  // Kept as a mistake, and remembered on the page as a word to fix.
  const store = app.mods.require('src/lib/reciteMemory/store');
  const { wordMemories } = app.mods.require('src/lib/reciteMemory/memory');
  await app.until(() => store.memoryRecords(setup.uid).some((r: { kind: string }) => r.kind === 'take'), 'the take to be kept');
  const take = store.memoryRecords(setup.uid).find((r: { kind: string }) => r.kind === 'take');
  expect(take).toMatchObject({ mistakes: 1, marks: [{ id: 'c' }] });
  expect(take.marks[0]).not.toHaveProperty('corrected');
  expect([...wordMemories(store.memoryRecords(setup.uid)).values()].filter((m: { open: boolean }) => m.open).map((m: { w: number }) => m.w)).toEqual([first + 1]);
  await app.close();
});

it('[RECITE-33] in the store app the same (released with 1.0.5): a corrected mark stays red, and a take-back for it keeps the mistake', async () => {
  mockDev = false;
  const { app, words, first, wrong, target } = await saidWrong();

  // The same mark again, corrected: still a wrong word, still red, still one mark.
  await say(app, { type: 'mark', mark: { ...wrong, corrected: true } });
  await app.idle(50);
  expect(app.screen.queryByTestId('live-highlight-corrected', { includeHiddenElements: true })).toBeNull();
  expect(app.screen.queryByTestId('live-highlight-word', { includeHiddenElements: true })).toBeTruthy();
  expect(target().props.accessibilityLabel).toBe(`Wrong word, ${words.uthmani(first + 1)}`);

  // Taken back for being corrected: it stays on the page, a mistake, as in Revisely Dev (the summary's count: the test above).
  await say(app, { type: 'unmark', id: 'c', why: 'corrected' });
  await app.idle(50);
  expect(app.screen.queryByTestId('live-highlight-word', { includeHiddenElements: true })).toBeTruthy();
  expect(target().props.accessibilityLabel).toBe(`Wrong word, ${words.uthmani(first + 1)}`);
  await app.close();
});

// A case properties/reciteResume.property.ts found, on the screen: the checker looked for the reciter and found
// them before the word was fixed. Sent again, the search opened but the place found was left out, so it never closed, and
// the word fixed on the spot went as the search's.
it('[RECITE-5] in the store app a word fixed on the spot after a search keeps its mistake when the connection drops and the take is checked again', async () => {
  mockDev = false;
  const { app, first, wrong, fireEvent } = await saidWrong();
  const score = (reached: number, mistakes: number): LiveEvent => ({ type: 'score', score: { reached, mistakes, tajweed: 0, unclear: 0, accuracy: 1 - mistakes / reached } });
  const rest: LiveEvent[] = [
    { type: 'seek', on: true, t: 6 },
    { type: 'locked', w: first + 1, s: 1, a: 1, t: 8 },
    { type: 'at', w: first + 1, t: 8 },
    { type: 'unmark', id: 'c', why: 'corrected' },
    { type: 'at', w: first + 5, t: 11 },
    score(6, 0),
  ];
  for (const e of rest) await say(app, e);
  await app.until(() => pillText(app) != null, 'the score in the bar');
  const before = pillText(app);
  expect(before).not.toBe('100%');

  // Twice the connection drops, and the take comes back on a checker that doesn't hold it: everything again from the start.
  for (let n = 0; n < 2; n++) {
    await say(app, { type: 'ready', take: 't1', protocol: 10, from: 0 });
    for (const e of [{ type: 'locked', w: first, s: 1, a: 1, t: 3 }, { type: 'at', w: first + 3, t: 3 }, { type: 'mark', mark: wrong }, score(4, 1), ...rest] as LiveEvent[]) {
      await say(app, e);
      expect(pillText(app)).toBe(before);
    }
    expect(app.screen.queryByTestId('live-highlight-word', { includeHiddenElements: true })).toBeTruthy();
  }

  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-stop'));
  });
  await say(app, {
    type: 'done',
    result: { v: 2, take: 't1', from: first, to: first + 7, secs: 20, marks: [], score: { reached: 7, mistakes: 0, tajweed: 0, unclear: 0, accuracy: 1 }, start: first },
  });
  await app.until(() => app.screen.queryByTestId('recite-result') != null, 'the take’s result in the bar');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-result'));
  });
  await app.until(() => app.screen.queryByTestId('take-summary-mistakes') != null, 'the summary');
  expect(plain(app.screen.getByTestId('take-summary-mistakes').props.children)).toBe('1 mistake');
  await app.close();
});
