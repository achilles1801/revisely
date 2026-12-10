// A mark's card shows the line of the page its word is on and, under it, what was heard and what it should be (BEHAVIOUR.md,
// RECITE-37; Majd, Nov 29 2026, of the card before: "the words r so compressed i can't even tell what the mistake is"). The
// real session screen, opened from Home, in Revisely Dev and in the store app, which keeps the card it has, against the
// emulators. The checker is a stand-in at its socket, as in reciteCorrected.scenario; what it sends goes through the app's
// own reading of it.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import { tapPoint } from '../harness/pager';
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
const plain = (x: unknown) => String(Array.isArray(x) ? x.join('') : x).replace(/[ ‑⁨⁩]/g, (c) => (c === ' ' ? ' ' : c === '‑' ? '-' : ''));

/** A session reciting Al-Fatihah with Mark mistakes, the checker in place, and a tap on one of its words. */
async function taking() {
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

  const first = words.verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 10 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 3 });
  const tap = async (w: number) => {
    const box = app.mods.require('src/lib/reciteLive/geometry').wordBox(words, w);
    await app.act(() => tapPoint((box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2));
    await app.until(() => app.screen.queryByTestId('mark-card-layer', { includeHiddenElements: true }) != null, 'the mark’s card');
  };
  return { app, words, first, tap, fireEvent };
}

const text = (...points: number[]) => String.fromCodePoint(...points);
const hidden = { includeHiddenElements: true };
const texts = (app: OpenApp, id: string) => app.screen.getAllByTestId(id, hidden).map((n: { props: { children: unknown } }) => n.props.children);
const flat = (s: unknown): Record<string, number> => Object.assign({}, ...[s].flat(Infinity).filter(Boolean));

// 1:1's third word, its last kasra said as a damma: what the checker says of it, its sounds spelled out.
const haraka = (first: number): Mark => ({
  id: 'h',
  w: first + 2,
  ayah: [1, 1],
  kind: 'harakat',
  sure: 'clear',
  slip: { expected: text(0x650), heard: text(0x64f) },
  heard: text(0x631, 0x651, 0x64e, 0x62d, 0x645, 0x64e, 0x627, 0x646, 0x64f),
  heardExact: false,
});

// The same word, its meem's fatha not said: the checker sends that as a letter's mark, with no slip.
const dropped = (first: number): Mark => ({
  id: 'd',
  w: first + 2,
  ayah: [1, 1],
  kind: 'letter',
  sure: 'clear',
  heard: text(0x631, 0x651, 0x64e, 0x62d, 0x645, 0x627, 0x646, 0x650),
  heardExact: false,
});

afterEach(() => {
  mockDev = true;
});

it('[RECITE-37] a wrong haraka’s card: the page’s line, and the one letter as heard and as it should be, off its word', async () => {
  const { app, words, first, tap, fireEvent } = await taking();
  await say(app, { type: 'mark', mark: haraka(first) });
  await app.until(() => app.screen.queryByTestId('live-mark-harakat', hidden) != null, 'the mark on the page');
  await tap(first + 2);

  // Its noon, with the damma heard and the kasra the page has, each named; no row of words.
  expect(texts(app, 'mark-side-letter')).toEqual([text(0x646, 0x64f), text(0x646, 0x650)]);
  expect(texts(app, 'mark-side-name')).toEqual(['Damma', 'Kasra']);
  expect(texts(app, 'mark-side-label')).toEqual(['Heard', 'Should be']);
  expect(app.screen.queryByText('Expected')).toBeNull();
  expect(app.screen.queryByText('As heard')).toBeNull();
  // The line: the page's image where it is on the phone, its words in the app's Arabic where it isn't.
  expect(app.screen.queryByTestId('mark-line', hidden) ?? app.screen.queryByTestId('mark-line-words', hidden)).toBeTruthy();

  // Laid out, it is beside its word, never on it.
  await app.act(async () => {
    fireEvent(app.screen.getByTestId('mark-card-layer', hidden), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 393, height: 852 } } });
  });
  await app.act(async () => {
    fireEvent(app.screen.getByTestId('mark-card-inside', hidden), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 250 } } });
  });
  const card = flat(app.screen.getByTestId('mark-card', hidden).props.style);
  expect(card.opacity).toBe(1);
  const box = app.mods.require('src/lib/reciteLive/geometry').wordBox(words, first + 2);
  expect(card.top >= box.y1 + 8 || card.top + 250 + 28 <= box.y0 - 8 + 1).toBe(true);
  expect(words.uthmani(first + 2)).toContain(text(0x646, 0x650));
  await app.close();
});

it('[RECITE-37] [RECITE-33] a wrong word’s card shows both words, and stays a wrong word when the checker sends it again corrected', async () => {
  const { app, words, first, tap, fireEvent } = await taking();
  const wrong: Mark = { id: 'c', w: first + 1, ayah: [1, 1], kind: 'word', detail: 'lookalike', sure: 'clear', heard: text(0x631, 0x64e, 0x628, 0x651, 0x650), heardExact: true };
  await say(app, { type: 'mark', mark: wrong });
  await app.until(() => app.screen.queryByTestId('live-mark-word', hidden) != null, 'the mark on the page');
  await tap(first + 1);
  // Its words are measured as the phone draws them, then it is drawn.
  await app.until(() => app.screen.queryAllByTestId('mark-word-measure', hidden).length > 0 || app.screen.queryByTestId('mark-card', hidden) != null, 'its words to be measured');
  for (const n of app.screen.queryAllByTestId('mark-word-measure', hidden)) {
    await app.act(async () => {
      fireEvent(n, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 90, height: 100 } } });
    });
  }
  await app.until(() => app.screen.queryByTestId('mark-card', hidden) != null, 'the mark’s card');
  expect(texts(app, 'mark-side-word')).toEqual([wrong.heard, words.uthmani(first + 1)]);
  expect(app.screen.queryByTestId('mark-card-slip', hidden)).toBeNull();

  // Said right straight after (Majd, Dec 9 2026: a word fixed on the spot is a mistake): the card stays as it was.
  await say(app, { type: 'mark', mark: { ...wrong, corrected: true } });
  await app.idle(50);
  expect(app.screen.queryByTestId('mark-card', hidden)).toBeTruthy();
  expect(app.screen.queryByTestId('mark-card-slip', hidden)).toBeNull();
  expect(texts(app, 'mark-side-word')).toEqual([wrong.heard, words.uthmani(first + 1)]);
  expect(app.screen.queryByText('Corrected')).toBeNull();
  await app.close();
});

it('[RECITE-37] a vowel heard as dropped has one name: a wrong haraka on the page and on its card', async () => {
  const { app, first, tap } = await taking();
  await say(app, { type: 'mark', mark: dropped(first) });
  await app.until(() => app.screen.queryByTestId('live-mark-letter', hidden) != null, 'the mark on the page');
  expect(app.screen.getByTestId('live-mark-letter', hidden).props.accessibilityLabel).toMatch(/^Wrong haraka, /);
  await tap(first + 2);
  expect(app.screen.getByText('Wrong haraka')).toBeTruthy();
  expect(app.screen.queryByText('Wrong letter')).toBeNull();
  expect(texts(app, 'mark-side-name')).toEqual(['No fatha', 'Fatha']);
  await app.close();
});

it('[RECITE-37] the store app keeps its card: the words around it, expected and as heard', async () => {
  mockDev = false;
  const { app, first, tap } = await taking();
  await say(app, { type: 'mark', mark: haraka(first) });
  await app.until(() => app.screen.queryByTestId('live-mark-harakat', hidden) != null, 'the mark on the page');
  await tap(first + 2);
  expect(app.screen.getByText('Expected')).toBeTruthy();
  expect(app.screen.getByText('As heard')).toBeTruthy();
  expect(app.screen.queryByTestId('mark-side', hidden)).toBeNull();
  expect(app.screen.queryByTestId('mark-line', hidden)).toBeNull();
  // And the name that goes with it, for a vowel heard as dropped.
  await say(app, { type: 'mark', mark: dropped(first) });
  await app.until(() => app.screen.queryByTestId('live-mark-letter', hidden) != null, 'the second mark');
  expect(app.screen.getByTestId('live-mark-letter', hidden).props.accessibilityLabel).toMatch(/^Wrong letter, /);
  await app.close();
});
