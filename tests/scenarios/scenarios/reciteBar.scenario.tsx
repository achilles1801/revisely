// The take's bar on a small iPhone (BEHAVIOUR.md, RECITE-34): with the page hidden and a score, an SE had 3 pt for the
// words beside the clock, and a stray dot showed. The real session screen, opened from Home, in Revisely Dev, against the
// emulators. The checker is a stand-in at its socket (lib/reciteLive/socket), and the phone's layout is an SE's widths as
// captured (jest lays nothing out), the outermost edges.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent } from '../../../src/lib/reciteLive/contract';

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

const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));

const all = { includeHiddenElements: true };

/** A take on page 1 of a tester's session, from Home: the words before `first + 4` said. */
async function take(): Promise<{ app: OpenApp; first: number; words: { uthmani: (w: number) => string }; flat: (id: string) => Record<string, unknown> }> {
  setZone(ZONES.kolkata);
  setNow('2026-11-29 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-11-29 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  // A word waits for this scenario's own measurements (frame()), never for the real clock's 150 ms: a slow CI shard
  // drew one unmeasured between its event and the check (Dec 7 2026). The wait itself is BarWords.test's, on Jest's clock.
  app.mods.require('src/components/reciteLive/BarWords').setMeasureWaitForTests(null);
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true });
  const { fireEvent } = app.mods.rtl;
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic') != null, 'the mic in the controls');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic', all));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  const words = fixture.quranWords();
  const first = words.verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 3 });
  await say(app, { type: 'said', upTo: first + 3 });
  await app.until(() => app.screen.queryByTestId('recite-words', all) != null, 'the words in the bar');
  const { StyleSheet } = app.mods.require('react-native');
  return { app, first, words, flat: (id) => StyleSheet.flatten(app.screen.getByTestId(id, all).props.style) };
}

it('[RECITE-34] page hidden on an SE: the clock stays while the take runs (Majd, Dec 11 2026), on a Pro Max too; after Stop it steps aside, never lying over the score', async () => {
  const { app, first, flat } = await take();
  const { fireEvent } = app.mods.rtl;
  const laidOut = (middle: number, time: number) =>
    app.act(async () => {
      const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 30 } } });
      fireEvent(app.screen.getByTestId('recite-middle', all), 'layout', layout(middle));
      fireEvent(app.screen.getByTestId('recite-clock', all), 'layout', layout(time));
    });
  const clock = () => flat('recite-clock').display !== 'none';
  // Shown, on an SE: the clock and the words.
  await laidOut(132, 43.5);
  expect(clock()).toBe(true);
  // Hidden: 3 pt are left beside the clock. While the take runs it stays (Majd, Dec 11 2026: "I can't actually see the time
  // that's being elapsed"); the words have what is left beside it.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-eye', all));
  });
  await laidOut(56.5, 43.5);
  expect(clock()).toBe(true);
  expect(app.screen.getByTestId('recite-middle', all).props.accessibilityLabel).toMatch(/^\d+:\d\d/);
  // Shown again: the clock is back.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-eye', all));
  });
  await laidOut(132, 0);
  expect(clock()).toBe(true);
  // A Pro Max, hidden: nothing changes.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-eye', all));
  });
  await laidOut(122, 43);
  expect(clock()).toBe(true);

  // Stop, on an SE with the page hidden: the result has the room, the clock doesn't lie over the score.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-stop', all));
  });
  await say(app, { type: 'done', result: { v: 2, take: 't1', from: first, to: first + 7, secs: 20, marks: [], score: null, start: first } });
  await app.until(() => app.screen.queryByTestId('recite-result', all) != null, 'the result in the bar');
  await laidOut(104.5, 43.5);
  await app.act(async () => {
    fireEvent(app.screen.getByTestId('recite-measure', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 125, height: 18 } } });
  });
  expect(clock()).toBe(false);
  expect(flat('recite-result')).toMatchObject({ flexShrink: 1 });
  // A Pro Max has room for both.
  await laidOut(170, 31);
  expect(clock()).toBe(true);
  await app.close();
});

// Majd, Nov 29 2026: "if both fit then both should be shown". The bar drew the older word and cut off the one just said.
it('[RECITE-35] both of the last two words when both fit, else only the newest, on every width; the clock never moves, and a word is drawn one way only', async () => {
  const { app, first, words, flat } = await take();
  const { fireEvent } = app.mods.rtl;
  const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 50 } } });
  /** The room the bar leaves its words on a phone, and the width of each letter it draws. */
  const place = (width: number) =>
    app.act(async () => {
      fireEvent(app.screen.getByTestId('recite-words-place', all), 'layout', layout(width));
    });
  const letters = (text: string) => [...text.normalize('NFD').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')].length;
  const widthOf = (text: string) => 9 * letters(text);
  const frame = () =>
    app.act(async () => {
      for (const m of app.screen.queryAllByTestId('recite-measure', all)) m.props.onLayout(layout(widthOf(m.props.children)));
    });
  const drawn = (): string[] => {
    const children = app.screen.getByTestId('recite-words', all).props.children as { props: { children: unknown[] } }[];
    return children.map((c) => c.props.children[1] as string);
  };
  const still = () => [flat('recite-middle').justifyContent, flat('recite-words-place').flex, flat('recite-clock').flexShrink];
  const label = () => app.screen.getByTestId('recite-middle', all).props.accessibilityLabel as string;

  await frame();
  const calm = still();
  expect(calm).toEqual(['flex-start', 1, 0]);
  const text = (w: number) => words.uthmani(w);
  // Every width a phone leaves them, hidden and shown: what is drawn is what fits, and nothing else has moved.
  for (const width of [42.5, 50.5, 56.5, 69, 78.5, 126, 145, 218]) {
    await place(width);
    await frame();
    const pair = [text(first + 2), text(first + 3)];
    expect(drawn()).toEqual(widthOf(pair.join(' ')) <= width ? pair : [pair[1]]);
    expect(still()).toEqual(calm);
    expect(label()).toContain(pair[1]);
  }
  // The rest of Al-Fatihah's words come one after another on a Pixel 6 with the page hidden, the score's digits changing
  // the room under each: a word shows only once measured, and then stays as it is drawn.
  await place(50.5);
  await frame();
  for (let w = first + 4; w < first + 12; w++) {
    const before = drawn();
    await say(app, { type: 'at', w });
    await say(app, { type: 'said', upTo: w });
    const waiting = app.screen.queryAllByTestId('recite-measure', all).length > 0;
    if (waiting) expect(drawn()).toEqual(before);
    await frame();
    const now = drawn();
    expect(now[now.length - 1]).toBe(text(w));
    for (const wobble of [5, 0, 5]) {
      await place(50.5 + wobble);
      expect(drawn()).toEqual(now);
      expect(still()).toEqual(calm);
    }
    await place(50.5);
  }
  await app.close();
});
