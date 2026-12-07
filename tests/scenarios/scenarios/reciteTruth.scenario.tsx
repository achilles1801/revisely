// Grading the checker (BEHAVIOUR.md, RECITE-39; Majd, Dec 6 2026: "if improving our model to be better than tarteel is an
// option then why r we not doing that, there's no point in waiting"). After a take Majd says of each mark Right (a real
// mistake) or Wrong (said right), and notes a word it missed ("Missed one here", with its kind); the answers are kept with
// the take's record on the account, for the lab's truth set (functions/scripts/recite-truth.js). Labels only: the marks and
// the score stay as they were. The real session screen and reader in Revisely Dev, against the emulators; the checker is a
// stand-in at its socket, as in reciteCorrected.scenario: what it sends goes through the app's own reading of it.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { listServerDocs, setServerDoc } from '../harness/serverDocs';
import { Home, homeStack, readerStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import { tapPoint } from '../harness/pager';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';
import type { TakeRecord } from '../../../src/lib/reciteMemory/record';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it (Not a mistake's label included).
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn(), sendLabel: jest.fn() }));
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
const hidden = { includeHiddenElements: true };

async function press(app: OpenApp, testID: string, index = 0): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryAllByTestId(testID, hidden).length > index, testID);
  const el = app.screen.getAllByTestId(testID, hidden)[index];
  await app.act(async () => {
    fireEvent.press(el);
  });
  await app.idle(50);
}

/** A touch on a card's backdrop (it closes on the touch itself, as any touch outside the card does). */
async function touchOutside(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.act(async () => {
    fireEvent(app.screen.getByTestId(testID, hidden), 'responderGrant', { nativeEvent: {} });
  });
  await app.idle(50);
}

const selected = (app: OpenApp, testID: string, index = 0): boolean =>
  app.screen.getAllByTestId(testID, hidden)[index].props.accessibilityState?.selected === true;

/** A tap on word `w` of the page shown. */
async function tapWord(app: OpenApp, w: number): Promise<void> {
  const words = app.mods.require('src/lib/recite/__fixtures__/quranWords').quranWords();
  const box = app.mods.require('src/lib/reciteLive/geometry').wordBox(words, w);
  await app.act(() => tapPoint((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2));
  await app.idle(50);
}

/** Waits for the server to say so (the take's record goes a moment after its last change, then through the outbox). */
async function untilServer(app: OpenApp, pred: () => Promise<boolean>, what: string): Promise<void> {
  for (let i = 0; i < 300; i++) {
    if (await pred()) return;
    await app.idle(50);
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** The account's takes as the server has them. */
async function takesOnServer(uid: string): Promise<Array<Record<string, unknown>>> {
  return (await listServerDocs(`users/${uid}/reciteTakes`)).filter((d) => d.kind === 'take');
}

it('[RECITE-39] a take just finished: Right or Wrong on each mark in its summary and on its card, and Missed one here on a word without one, kept with the take; the marks and score stay', async () => {
  delete mockChecker.start;
  setZone(ZONES.kolkata);
  setNow('2026-12-06 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  // It has Mark mistakes: Premium, as Revisely Dev's Get Premium gives it (written by the server, never the app).
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-06 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  // Grading is on by default (Settings → Testing): nothing to set but the notice.
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const words = fixture.quranWords();
  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await press(app, 'recite-mic');
  await app.until(() => mockChecker.start != null, 'the take to start');

  // Al-Fatihah 2 (a take from the Qur'an's first word, 1:1's, isn't kept on the account: firestore.rules wants a first word
  // of 1 or more): its second word said as another word, its third word's kasra as a damma.
  const first = words.verseFirstWord(1, 2);
  const wrong: Mark = { id: 'c', w: first + 1, ayah: [1, 2], kind: 'word', detail: 'lookalike', sure: 'clear', heard: 'لِلَّهِ', heardExact: true };
  const haraka: Mark = { id: 'h', w: first + 2, ayah: [1, 2], kind: 'harakat', sure: 'clear', slip: { expected: 'ِ', heard: 'ُ' }, heard: 'رَبُّ', heardExact: false };
  await say(app, { type: 'ready', take: 't1', protocol: 10 });
  await say(app, { type: 'locked', w: first, s: 1, a: 2 });
  await say(app, { type: 'at', w: first + 3 });
  // During the take: no Right or Wrong (the score's summary so far has none).
  await say(app, { type: 'mark', mark: wrong });
  await press(app, 'recite-stop');
  await say(app, {
    type: 'done',
    result: { v: 2, take: 't1', from: first, to: first + 7, secs: 20, marks: [wrong, haraka], score: { reached: 7, mistakes: 2, tajweed: 0, unclear: 0, accuracy: 5 / 7 }, start: first },
  });
  await app.until(() => app.screen.queryByTestId('recite-result') != null, 'the take’s result in the bar');
  await press(app, 'recite-result');
  await app.until(() => app.screen.queryByTestId('take-summary-mistakes') != null, 'the summary');

  // Each finding has Right and Wrong, none chosen; the head says how many are graded and how to note a missed one.
  expect(app.screen.getAllByTestId('take-summary-truth-pair', hidden)).toHaveLength(2);
  const graded = () => String(app.screen.getByTestId('take-summary-graded', hidden).props.children);
  expect(graded()).toMatch(/^Graded 0 of 2 · Missed one\? Tap its word on the page\.$/);
  // The wrong word was a real mistake; the haraka was said right. One tap each.
  await press(app, 'take-summary-truth-right', 0);
  await press(app, 'take-summary-truth-wrong', 1);
  expect(selected(app, 'take-summary-truth-right', 0)).toBe(true);
  expect(selected(app, 'take-summary-truth-wrong', 1)).toBe(true);
  await app.until(() => graded().startsWith('Graded 2 of 2'), 'both graded');
  // A tap on the answer given takes it back; another gives it again.
  await press(app, 'take-summary-truth-wrong', 1);
  await app.until(() => graded().startsWith('Graded 1 of 2'), 'one taken back');
  await press(app, 'take-summary-truth-wrong', 1);
  await app.until(() => graded().startsWith('Graded 2 of 2'), 'graded again');
  // Labels only: the mistakes and the score are as they were.
  expect(String(app.screen.getByTestId('take-summary-mistakes', hidden).props.children)).toBe('2 mistakes');

  // Done: the take's marks stay on the page. Its card shows the answer given, and can change it.
  await press(app, 'take-summary-done');
  await app.until(() => app.screen.queryByTestId('take-summary') == null, 'the summary to close');
  await tapWord(app, first + 1);
  await app.until(() => app.screen.queryByTestId('mark-card-layer', hidden) != null, 'the mark’s card');
  expect(selected(app, 'mark-card-truth-right')).toBe(true);
  expect(selected(app, 'mark-card-truth-wrong')).toBe(false);
  await touchOutside(app, 'mark-card-backdrop');
  await app.until(() => app.screen.queryByTestId('mark-card-layer', hidden) == null, 'the card to close');

  // A word with no mark, said wrong: Missed one here, its kind, and the card closes. Two taps.
  await tapWord(app, first + 3);
  await app.until(() => app.screen.queryByTestId('missed-card', hidden) != null, 'the Missed one here card');
  expect(app.screen.getAllByTestId('missed-card-word', hidden)[0].props.children).toBe(words.uthmani(first + 3));
  // A Words & harakat take: no tajweed to note.
  expect(app.screen.queryByTestId('missed-card-tajweed', hidden)).toBeNull();
  await press(app, 'missed-card-harakat');
  await app.until(() => app.screen.queryByTestId('missed-card', hidden) == null, 'the card to close');
  // Opened again, it shows what was noted.
  await tapWord(app, first + 3);
  await app.until(() => app.screen.queryByTestId('missed-card', hidden) != null, 'the card again');
  expect(selected(app, 'missed-card-harakat')).toBe(true);
  await touchOutside(app, 'missed-card-backdrop');
  await app.until(() => app.screen.queryByTestId('missed-card', hidden) == null, 'the card to close');

  // On the account, with the take: both answers and the missed word; its marks and score untouched.
  await untilServer(app, async () => {
    const [take] = await takesOnServer(setup.uid);
    const truth = take?.truth as { marks?: unknown[]; missed?: unknown[] } | undefined;
    return truth?.marks?.length === 2 && truth.missed?.length === 1;
  }, 'the answers on the account');
  const [take] = await takesOnServer(setup.uid);
  expect(take).toMatchObject({
    mistakes: 2,
    marks: [{ id: 'c' }, { id: 'h' }],
    truth: {
      marks: expect.arrayContaining([expect.objectContaining({ id: 'c', v: 'right' }), expect.objectContaining({ id: 'h', v: 'wrong' })]),
      missed: [expect.objectContaining({ w: first + 3, kind: 'harakat' })],
    },
  });
  await app.close();
});

const W = 31453; // ٱلْمُتَصَدِّقِينَ, Yusuf 88, on page 246
const lookalike: Mark = { id: `${W}:word:lookalike`, w: W, ayah: [12, 88], kind: 'word', detail: 'lookalike', heard: 'ٱلْمُحْسِنِينَ', heardExact: true, t: [41.2, 42], sure: 'clear' };

it('[RECITE-39] a past take shown on its page is graded the same way, and with the Testing switch off there is nothing to grade', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-06 20:12');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(240, 250), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(app.uid);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const uid = app.uid;
  const { remember } = app.mods.require('src/lib/reciteMemory/store');
  const record: TakeRecord = { id: 'take1', kind: 'take', take: 'tk1', createdAt: Date.now(), rev: Date.now(), day: '2026-12-06', level: 'strict', hidden: false, from: 31413, to: 31458, secs: 100, mistakes: 1, tajweed: 0, unclear: 0, accuracy: 0.99, marks: [lookalike], passed: [], recordingId: null };
  await app.act(() => remember(uid, record));
  await app.untilSynced();
  await app.close();

  app = await phone.open(readerStack);
  await app.untilLoaded();
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(app.mods.require('src/lib/recite/__fixtures__/quranWords').wordsData());
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(() => nav.current.navigate('QuranReader', { pageNumber: 246, showTake: 'take1' }));
  await app.until(() => app.screen.queryByTestId('shown-take-bar') != null, 'the take on its page');

  // Its summary, from its card: Right on its one mark.
  await press(app, 'shown-take-open');
  await app.until(() => app.screen.queryByTestId('take-summary') != null, 'the take’s summary');
  await press(app, 'take-summary-truth-right');
  await app.until(() => String(app.screen.getByTestId('take-summary-graded', hidden).props.children).startsWith('Graded 1 of 1'), 'graded');
  await press(app, 'take-summary-done');
  await app.until(() => app.screen.queryByTestId('take-summary') == null, 'the summary to close');

  // A word of it with no mark: a Strict take offers tajweed too. Skipped, noted.
  await tapWord(app, W - 2);
  await app.until(() => app.screen.queryByTestId('missed-card', hidden) != null, 'the Missed one here card');
  expect(app.screen.getByTestId('missed-card-tajweed', hidden)).toBeTruthy();
  await press(app, 'missed-card-skipped');
  // Kept with the take on this phone and the account, its mark and count as they were.
  const store = app.mods.require('src/lib/reciteMemory/store');
  const mine = () => store.memoryRecords(uid).find((r: { id: string }) => r.id === 'take1') as TakeRecord | undefined;
  await app.until(() => mine()?.truth?.missed.length === 1, 'the missed word kept');
  expect(mine()).toMatchObject({ mistakes: 1, marks: [{ id: lookalike.id }], truth: { marks: [{ id: lookalike.id, v: 'right' }], missed: [{ w: W - 2, kind: 'skipped' }] } });
  await untilServer(app, async () => ((await takesOnServer(uid))[0]?.truth as { missed?: unknown[] } | undefined)?.missed?.length === 1, 'on the account');

  // Taken back: tap the word, tap the kind noted.
  await tapWord(app, W - 2);
  await app.until(() => app.screen.queryByTestId('missed-card', hidden) != null, 'the card again');
  await press(app, 'missed-card-skipped');
  await app.until(() => mine()?.truth?.missed.length === 0 || mine()?.truth?.missed == null, 'the missed word taken back');

  // The Testing switch off: no Right or Wrong in the summary, and a tap on a word opens nothing.
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(uid, { truthMarks: false });
  await app.idle(50);
  await press(app, 'shown-take-open');
  await app.until(() => app.screen.queryByTestId('take-summary') != null, 'the summary');
  expect(app.screen.queryByTestId('take-summary-truth-pair', hidden)).toBeNull();
  expect(app.screen.queryByTestId('take-summary-graded', hidden)).toBeNull();
  await press(app, 'take-summary-done');
  await app.until(() => app.screen.queryByTestId('take-summary') == null, 'the summary to close');
  await tapWord(app, W - 2);
  expect(app.screen.queryByTestId('missed-card', hidden)).toBeNull();
  await app.close();
});
