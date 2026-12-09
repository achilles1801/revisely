// A take checked on the phone is kept, however soon its engine answers (BEHAVIOUR.md RMEM-1). Majd, Dec 8 2026, of two Recite
// takes in his revision: "I ended it ... and I don't see it in today's journal at all". Each had its summary, and neither reached his
// account or his phone's own copy: Recite's memory told a new take by seeing it `connecting` on screen, and the phone's engine says
// `ready` within milliseconds, before the screen has drawn the take starting. The server's `ready` comes after a network round trip,
// so takes on the server were kept. Every phone take since Dec 7 had been lost that way (the app rebuilt them from their audio at its
// next start, with no marks).
//
// The real session screen, reader, outbox and Activity in Revisely Dev, against the emulators (the real rules). The checker is a
// stand-in at its socket, as in reciteSummaryWait.scenario, and here answers `ready` as the phone's engine can: before the take's
// start has been drawn.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { listServerDocs, setServerDoc } from '../harness/serverDocs';
import { Home, readerStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import type { LiveEvent, Mark } from '../../../src/lib/reciteLive/contract';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn(), sendLabel: jest.fn() }));
const mockChecker: { onEvent?: (e: LiveEvent) => void; takes: number } = { takes: 0 };
jest.mock('../../../src/lib/reciteLive/socket', () => ({
  ...jest.requireActual('../../../src/lib/reciteLive/socket'),
  socketFeed: () => (_start: Record<string, unknown>, handlers: { onEvent: (e: LiveEvent) => void }) => {
    mockChecker.onEvent = handlers.onEvent;
    mockChecker.takes++;
    // As the phone's engine (localFeed names the take): `ready` at once, in the same moment the take starts, before any drawing.
    handlers.onEvent({ type: 'ready', take: `phone-take-${mockChecker.takes}`, protocol: 10 });
    return { sendAudio: () => undefined, send: () => undefined, close: () => undefined, audioClip: () => new Int16Array(0) };
  },
}));

const DAY = '2026-12-08';
const hidden = { includeHiddenElements: true };
const shows = (app: OpenApp, testID: string) => app.screen.queryAllByTestId(testID, hidden).length > 0;
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
const say = (app: OpenApp, e: LiveEvent) => app.act(async () => mockChecker.onEvent?.(e));

async function press(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => shows(app, testID), testID);
  await app.act(async () => {
    fireEvent.press(app.screen.getAllByTestId(testID, hidden)[0]);
  });
  await app.idle(50);
}

/** Al-Fatihah 1 to 3 with one wrong word, as the engine ends a take. */
const wrong = (first: number): Mark => ({ id: `${first + 5}:word:lookalike`, w: first + 5, ayah: [1, 2], kind: 'word', detail: 'lookalike', sure: 'clear', heard: 'لِلَّهِ', heardExact: true });
const done = (first: number, take: string): LiveEvent => ({
  type: 'done',
  result: { v: 2, take, from: first, to: first + 10, secs: 20, marks: [wrong(first)], score: { reached: 10, mistakes: 1, tajweed: 0, unclear: 0, accuracy: 0.9 }, start: first },
});

it('[RMEM-1] [RECITE-9] [ACT-64] a take whose engine answers before its start is drawn is kept: on the account, and a row of the day’s Revised', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 16:00`);
  const phone = new Phone();
  // As Majd's: Count my time on.
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5, countTime: true } as Record<string, unknown> });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setServerDoc(`entitlements/${setup.uid}`, { premium: { source: 'dev', grantedAt: Date.now(), until: null } });
  await setup.close();

  setNow(`${DAY} 17:00`);
  const app = await phone.open(readerStack);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  app.mods.require('expo-audio').getRecordingPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: false });
  app.mods.require('src/lib/reciteCheck/settings').setReciteCheckSettings(setup.uid, { noticeSeen: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await session.tapPage();
  await app.until(() => shows(app, 'recite-mic-badge-check'), 'the mic to mark mistakes');

  // Two takes, one after the other, each `ready` before its start is drawn (Majd: "I did 2 separate ones").
  const first = fixture.quranWords().verseFirstWord(1, 1);
  const takes: string[] = [];
  for (const n of [1, 2]) {
    await press(app, 'recite-mic');
    await app.until(() => mockChecker.takes === n, `take ${n} to start`);
    await say(app, { type: 'locked', w: first, s: 1, a: 1 });
    await say(app, { type: 'at', w: first + 9 });
    await press(app, 'recite-stop');
    await say(app, done(first, `phone-take-${n}`));
    // Its answer: in the summary, or the bar's result (where the summary waits).
    await app.until(() => shows(app, 'take-summary-mistakes') || shows(app, 'recite-result'), `take ${n}'s answer`);
    if (shows(app, 'take-summary-done')) {
      await press(app, 'take-summary-done');
      await app.until(() => !shows(app, 'take-summary-mistakes'), `take ${n}'s summary closed`);
    }
    await press(app, 'recite-close');
    await app.until(() => !shows(app, 'recite-bar'), `take ${n} closed`);
  }

  // Both on the account, each its own, with its mark.
  await app.untilSynced();
  const kept = (await listServerDocs(`users/${setup.uid}/reciteTakes`)).filter((d) => d.kind === 'take');
  expect(kept.map((d) => [d.take, d.mistakes, d.unfinished ?? false, d.day]).sort()).toEqual([
    ['phone-take-1', 1, false, DAY],
    ['phone-take-2', 1, false, DAY],
  ]);
  takes.push(...kept.map((d) => d.id));

  // The page revised, and back from the session: its time goes to the day, each take a row of its Revised, where Majd looked.
  await session.swipe();
  await session.back();
  await app.untilSynced();
  await app.act(() => nav(app).current.navigate('ActivityDay', { date: DAY }));
  for (const id of takes) await app.until(() => shows(app, `activity-revision-take-${id}`), `take ${id} under Revised`);
  // Each once: no Recited block lists them as well.
  expect(app.screen.queryAllByTestId('activity-take-head', hidden)).toHaveLength(2);
  await app.close();
});
