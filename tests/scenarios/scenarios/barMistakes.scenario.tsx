// The take's bar with Takes by their mistakes on (BEHAVIOUR.md RECITE-47, Revisely Dev): the take's mistakes in the
// score's place, as everything after the take says them (RECITE-40), never a percentage coloured like a mistake. The real
// session screen, opened from Home, against the emulators; the checker is a stand-in at its socket
// (lib/reciteLive/socket), the outermost edge of an outside service.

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
const note = (app: OpenApp) => app.screen.queryByTestId('recite-note', { includeHiddenElements: true });

it('[RECITE-47] with Takes by their mistakes on, the bar says the take’s mistakes, in its own grey; off, its percentage', async () => {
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
  const settings = app.mods.require<typeof import('../../../src/lib/reciteCheck/settings')>('src/lib/reciteCheck/settings');
  settings.setMistakesFirstForTests(true);
  settings.setReciteCheckSettings(setup.uid, { noticeSeen: true, amberExplained: true, mistakesFirst: true });
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const { fireEvent } = app.mods.rtl;
  const words = fixture.quranWords();
  const pill = () => app.screen.queryByTestId('recite-score', { includeHiddenElements: true });
  const pillText = () => {
    const p = pill();
    return p ? app.mods.rtl.within(p).queryAllByText(/./)[0]?.props.children : null;
  };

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

  await app.until(() => pillText() === 'No mistakes', 'No mistakes in the bar');
  await say(app, { type: 'mark', mark: { id: 'w', w: first + 1, ayah: [1, 1], kind: 'word', sure: 'clear', heard: 'ٱللَّهُ', heardExact: true } });
  await app.until(() => pillText() === '1 mistake', 'the take’s mistakes in the bar');
  // In the bar's own grey, never a mistake's colour; VoiceOver says what a tap shows.
  const v2 = app.mods.require<typeof import('../../../src/theme/v2')>('src/theme/v2');
  const greys = [false, true].map((dark) => v2.paletteV2(dark, 'indigo').bubble);
  expect(greys).toContain((pill()!.props.style as { backgroundColor?: string }[]).find((x) => x?.backgroundColor)?.backgroundColor);
  expect(app.screen.getByLabelText('1 mistake. Show your mistakes', { includeHiddenElements: true })).toBeTruthy();

  // Off: the percentage, as before.
  await app.act(async () => settings.setMistakesFirstForTests(false));
  await app.act(async () => settings.setReciteCheckSettings(setup.uid, { mistakesFirst: false }));
  await app.until(() => /%$/.test(String(pillText() ?? '')), 'the percentage back');
  await app.close();
});
