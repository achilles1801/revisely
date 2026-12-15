// Today done, then yesterday's leftovers added to it, where Home's ring is the button (HOME-15; Revisely Dev, and the store app
// from 1.0.5). A done day has no button under the ring (HOME-16), but the leftovers are still to revise, and revising them,
// credited to yesterday, brings the streak back until today ends (SESS-6). Before the fix the button stayed hidden: nothing on
// Home started them, so yesterday's grace was lost (found Dec 15 2026, the 1.0.5 store scenarios).
//
// The "partial-today" test scenario, loaded on Thursday 5 November 2026 at noon in Chicago (D): Juz 29–30 (562–604), five a day
// from D−5; D−5 to D−2 done; D−1 left at 582–584 of 582–586; today 587–591 with 587 and 588 revised.

import { pagesRange } from '../harness/account';
import { Home, homeStack } from '../harness/screens';
import { scenarioPhone, addDays } from '../harness/testScenario';
import type { Booted, OpenApp } from '../harness/phone';

jest.mock('../../../src/lib/release/homeV3', () => ({
  ...jest.requireActual('../../../src/lib/release/homeV3'),
  homeV3Enabled: () => true,
  useHomeV3: () => true,
}));
jest.mock('../../../src/lib/release/homeRing', () => ({
  ...jest.requireActual('../../../src/lib/release/homeRing'),
  homeRingEnabled: () => true,
}));

type AheadCredit = typeof import('../../../src/lib/aheadCredit');

/** Home with its ring as the button (HOME-15), as Revisely Dev and the store app from 1.0.5 have it. */
const ringHome = (mods: Booted) => {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<typeof import('../../../src/lib/release/ringOpens')>('src/lib/release/ringOpens').setRingOpensForTests(true);
  return homeStack(mods);
};

/** The pages credited to `day` (its own session's and those revised for it on other days). */
function creditedTo(app: OpenApp, day: string): number[] {
  const ahead = app.mods.require<AheadCredit>('src/lib/aheadCredit');
  return [...ahead.creditedOnDay(app.app.logs, day)].sort((a, b) => a - b);
}

const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;

it('[SESS-6] [HOME-15] [SESS-7] today done, then yesterday’s leftovers added to it: “Continue revision” starts them, and revising them, credited to yesterday, restores the day', async () => {
  const { phone, app: loaded, D } = await scenarioPhone('partial-today');
  await loaded.close();
  const app = await phone.open(ringHome);
  const home = new Home(app);
  await home.ready();
  await app.until(() => shows(app, 'today-ring-button'), 'the ring as the button');

  // Today's last three pages (589–591): today is done, and as a done day it has no button (HOME-15, HOME-16).
  const session = await home.startSession();
  expect(session.current()).toBe(589);
  await session.swipeThrough(3);
  await session.back();
  await app.untilSynced();
  expect(creditedTo(app, D)).toEqual(pagesRange(587, 591));
  await app.until(() => !shows(app, 'today-cta'), 'no button on a done day');

  // Today, from the ring: yesterday's two pages (585–586) are still offered until today ends (SESS-6). Add to today.
  await home.tap('today-ring-button');
  await app.until(() => shows(app, 'today-sheet-carry-over'), 'Today, with yesterday’s leftovers');
  await home.tap('today-sheet-carry-over');
  await app.until(() => (app.app.user?.carryOver?.pages ?? []).length > 0, 'the leftovers added to today');
  await app.untilSynced();
  await app.act(async () => {
    const { Modal } = app.mods.require<any>('react-native');
    app.screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });

  // Today is still done, but the added pages are left: the button is back, and goes on to them.
  await app.until(() => shows(app, 'today-cta'), 'the button for the pages added to today');
  expect(home.cta()).toBe('Continue revision');
  const catchUp = await home.startSession();
  expect(catchUp.pages()).toEqual(expect.arrayContaining([585, 586]));
  while (catchUp.current() !== 585) await catchUp.swipeBack();
  await catchUp.swipe();
  await catchUp.swipe();
  await catchUp.back();
  await app.untilSynced();

  // Credited to yesterday (SESS-7), so yesterday is whole and the run comes back (SESS-6); nothing left, no button again.
  expect(creditedTo(app, addDays(D, -1))).toEqual(pagesRange(582, 586));
  await app.until(() => !shows(app, 'today-cta'), 'no button once the added pages are revised');
  await app.close();
});
