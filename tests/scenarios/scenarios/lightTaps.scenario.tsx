// The few taps that are felt (BEHAVIOUR.md TAB-10, Revisely Dev; a user report, Dec 30 2026: "make the ui more satisfying to
// use ... even clicking certain things throughout the menu"): Home's main button and the eye that hides the page, lightly,
// and nothing around them. The real Home and session screen, opened from Home, against the emulators; the vibrator is a
// stand-in that writes down each one.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, homeStack } from '../harness/screens';
import { Phone } from '../harness/phone';

const mockFelt: string[] = [];
jest.mock('expo-haptics', () => ({
  ...jest.requireActual('expo-haptics'),
  impactAsync: jest.fn(async (style: string) => void mockFelt.push(style)),
  selectionAsync: jest.fn(async () => void mockFelt.push('selection')),
  notificationAsync: jest.fn(async () => void mockFelt.push('notification')),
}));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
}));
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));
const since = () => mockFelt.splice(0);

it('[TAB-10] Home’s main button and the eye are felt once each, lightly; a tap on the page is not; nothing with the switch off', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-12-29 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setup.close();

  setNow('2026-12-29 21:00');
  const app = await phone.open(homeStack);
  const taps = app.mods.require('src/lib/release/tapsAndSounds');
  taps.setTapsForTests('taps', true);
  const fixture = app.mods.require('src/lib/recite/__fixtures__/quranWords');
  app.mods.require('src/lib/recite/quranWords').setQuranWordsForTests(fixture.wordsData());
  const home = new Home(app);
  await home.ready();
  since();
  const session = await home.startSession();
  expect(since()).toEqual(['light']);

  await session.tapPage();
  await app.until(() => app.screen.queryByTestId('reader-eye') != null, 'the eye');
  expect(since()).toEqual([]);
  const { fireEvent } = app.mods.rtl;
  const eye = () =>
    app.act(async () => {
      fireEvent.press(app.screen.queryByTestId('recite-eye') ?? app.screen.getByTestId('reader-eye'));
    });
  await eye();
  expect(since()).toEqual(['light']);
  await eye();
  expect(since()).toEqual(['light']);

  // As the store app has it: the same tap, and nothing is felt.
  taps.setTapsForTests('taps', false);
  await eye();
  expect(since()).toEqual([]);
  await app.close();
});
