// A take from the Qur'an's first word is kept on the account (BEHAVIOUR.md, RMEM-1). Words are numbered from 0, Al-Fatihah's
// بِسْمِ (src/lib/recite/quranWords.ts), and until Dec 7 2026 firestore.rules wanted a take's first word to be 1 or more: the
// server refused such a take, the outbox dropped it, and it vanished from the phone too (found while building RECITE-39,
// whose scenario's take from there never reached the account). The real session screen in Revisely Dev, against the
// emulators (the real rules); the checker is a stand-in at its socket, as in reciteCorrected.scenario.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { listServerDocs, setServerDoc } from '../harness/serverDocs';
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

const say = (app: OpenApp, e: LiveEvent) =>
  app.act(async () => {
    const { parseEvent } = app.mods.require('src/lib/reciteLive/contract');
    const read = parseEvent(JSON.stringify(e.type === 'score' ? { type: 'score', ...e.score } : e));
    if (!read) throw new Error(`the app couldn't read ${e.type}`);
    mockChecker.onEvent?.(read);
  });

it('[RMEM-1] a take from Al-Fatihah’s first word reaches the account, and stays in Recited', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-07 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow('2026-12-07 21:00');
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
  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('recite-mic-badge-check') != null, 'the mic to mark mistakes');
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-mic', { includeHiddenElements: true }));
  });
  await app.until(() => mockChecker.start != null, 'the take to start');

  // Al-Fatihah from its first word, word 0, through its third ayah: no mistakes.
  const first = words.verseFirstWord(1, 1);
  expect(first).toBe(0);
  await say(app, { type: 'ready', take: 't1', protocol: 10 });
  await say(app, { type: 'locked', w: first, s: 1, a: 1 });
  await say(app, { type: 'at', w: first + 9 });
  await app.act(async () => {
    fireEvent.press(app.screen.getByTestId('recite-stop'));
  });
  await say(app, {
    type: 'done',
    result: { v: 2, take: 't1', from: first, to: first + 10, secs: 20, marks: [], score: { reached: 10, mistakes: 0, tajweed: 0, unclear: 0, accuracy: 1 }, start: first },
  });
  await app.until(() => app.screen.queryByTestId('recite-result') != null, 'the take’s result in the bar');

  // On the account, from word 0; and still on this phone once the server has answered.
  const store = app.mods.require('src/lib/reciteMemory/store');
  const kept = () => store.memoryRecords(setup.uid).find((r: { kind: string }) => r.kind === 'take');
  await app.until(() => kept() != null, 'the take kept on this phone');
  let onServer: Array<Record<string, unknown>> = [];
  for (let i = 0; i < 200 && onServer.length === 0; i++) {
    await app.idle(50);
    onServer = (await listServerDocs(`users/${setup.uid}/reciteTakes`)).filter((d) => d.kind === 'take');
  }
  expect(onServer).toEqual([expect.objectContaining({ from: 0, mistakes: 0 })]);
  await app.untilSynced();
  await app.idle(300);
  expect(kept()).toMatchObject({ from: 0 });
  await app.close();
});
