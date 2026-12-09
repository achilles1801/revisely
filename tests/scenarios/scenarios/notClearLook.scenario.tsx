// How Not clear shows on the page (BEHAVIOUR.md RECITE-41, Revisely Dev): a Settings › Testing pick, because it was drawn
// in the very amber of a counted wrong haraka. The real session screen, opened from Home, against the emulators; the
// checker is a stand-in at its socket (lib/reciteLive/socket), the outermost edge of an outside service.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setServerDoc } from '../harness/serverDocs';
import { Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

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
const count = (app: OpenApp, id: string) => app.screen.queryAllByTestId(id, { includeHiddenElements: true }).length;

it('[RECITE-41] [RECITE-31] Not clear is a line under its word, or amber, or only after the take, or the one amber beside red mistakes, as Settings › Testing picks', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-09 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  // It has Mark mistakes: Premium, as Revisely Dev's Get Premium gives it (written by the server, never the app).
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-09 21:00');
  const app = await phone.open(homeStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true });
  const look = app.mods.require<typeof import('../../../src/lib/release/unclearLook')>('src/lib/release/unclearLook');
  await app.act(async () => look.setUnclearLookForTests('under'));
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic'));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');
  const first = words.verseFirstWord(1, 1);
  await say(app, { type: 'ready', take: 't1', protocol: 6 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 4 });
  const unclear: Mark = { id: 'u', w: first + 1, ayah: [1, 1], kind: 'harakat', sure: 'likely', slip: { expected: 'ِ', heard: 'ُ' } };
  const slip: Mark = { id: 's', w: first + 2, ayah: [1, 1], kind: 'harakat', sure: 'clear', slip: { expected: 'ِ', heard: 'ُ' } };
  await say(app, { type: 'mark', mark: unclear });
  await say(app, { type: 'mark', mark: slip });

  // A line under the word (the default in Revisely Dev): Not clear is a line, the counted slip a wash; the first amber
  // line says which is which, leading with the Not clear that showed first (RECITE-31): never "a wrong haraka" for it.
  await app.until(() => count(app, 'live-highlight-slip-under') === 1, 'Not clear as a line');
  expect(count(app, 'live-highlight-slip')).toBe(1);
  await app.until(() => app.screen.queryByTestId('recite-note') != null, 'the amber line');
  expect(app.screen.getByTestId('recite-note').props.accessibilityLabel).toBe('Not clear: a line under a word, never counted. Amber: a wrong haraka or letter.');

  // Amber, like a wrong haraka: two washes, as before.
  await app.act(async () => look.setUnclearLookForTests('amber'));
  await app.until(() => count(app, 'live-highlight-slip') === 2, 'both as amber washes');
  expect(count(app, 'live-highlight-slip-under')).toBe(0);

  // Red for every mistake: the counted slip red, as a wrong word would be; Not clear the only amber.
  await app.act(async () => look.setUnclearLookForTests('red'));
  // The phone's theme, light or dark: the pair is that theme's red and amber.
  const v2 = app.mods.require<typeof import('../../../src/theme/v2')>('src/theme/v2');
  const pairs = [false, true].map((dark) => {
    const p = v2.paletteV2(dark, 'indigo');
    return JSON.stringify([p.markWord, p.markSlip].sort());
  });
  const fills = () =>
    JSON.stringify(
      app.screen
        .queryAllByTestId('live-highlight-slip', { includeHiddenElements: true })
        .map((e) => (e.props.style as { backgroundColor?: string }).backgroundColor)
        .sort(),
    );
  await app.until(() => pairs.includes(fills()), 'the slip red and Not clear amber');

  // Only after the take: nothing of Not clear while it runs.
  await app.act(async () => look.setUnclearLookForTests('after'));
  await app.until(() => count(app, 'live-highlight-slip') === 1, 'Not clear gone while reciting');
  expect(count(app, 'live-highlight-slip-under')).toBe(0);

  // Stopped, it shows as an amber wash.
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-stop'));
  });
  await say(app, { type: 'done', result: { v: 2, take: 't1', from: first, to: first + 6, secs: 20, marks: [unclear, slip], score: null, start: first } });
  await app.until(() => count(app, 'live-highlight-slip') === 2, 'Not clear back after the take');
  await app.act(async () => look.setUnclearLookForTests(undefined));
  await app.close();
});
