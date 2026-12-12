// Pages revised ahead are revised that day (AHEAD-6). Majd, Nov 9 2026, testing the release: "when i
// revise ahead, does that show up in coverage because i don't see it?" Coverage read each revision item by
// the day it is credited to, and skipped a credit for a later day: pages revised ahead with Keep going were
// missing from Coverage's figure and its views until their own day came.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { Home, activityStack, homeStack } from '../harness/screens';
import { Phone, type OpenApp } from '../harness/phone';

async function tap(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  const el = app.screen.getByTestId(testID);
  await app.act(async () => {
    fireEvent.press(el);
  });
  await app.idle(50);
}
const label = (app: OpenApp, testID: string) => app.screen.getByTestId(testID).props.accessibilityLabel as string;
const text = (app: OpenApp, testID: string) => app.screen.getByTestId(testID).props.children as string;

/**
 * Waits until the element reads `expected` (its label, or what `read` gives). An element can be there before its
 * figures: Coverage's once read "0% 0 of 23" the moment it appeared, before the account's items had come (#558's CI).
 */
async function untilReads(
  app: OpenApp,
  testID: string,
  expected: string | RegExp,
  read: (app: OpenApp, testID: string) => string = label,
): Promise<void> {
  const matches = (s: string) => (typeof expected === 'string' ? s === expected : expected.test(s));
  let last: string | undefined;
  try {
    await app.until(() => matches((last = read(app, testID))), `${testID} to read ${expected}`);
  } catch (e) {
    throw new Error(`${(e as Error).message}\nlast read: ${JSON.stringify(last)}`);
  }
}

it('[AHEAD-6] [ACT-26] today’s pages and the next day’s revised ahead: Coverage counts both, and the Page view shows them this week', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  // Juz 30 (582–604), five pages a day: 582–586 on the 2nd, 587–591 on the 3rd, 592–596 on the 4th.
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);

  setNow('2026-11-03 09:00');
  const h = await phone.open(homeStack);
  const home = new Home(h);
  await home.ready();
  const session = await home.startSession();
  expect(session.pages()).toEqual(pagesRange(587, 591));
  await session.swipeThrough(5);
  // Keep going: tomorrow's five, revised today.
  await session.keepGoing();
  expect(session.pages()).toEqual(pagesRange(592, 596));
  await session.swipeThrough(5);
  await session.back();
  await h.untilSynced();
  // Last revised and the shelf read each page's own record: the next day's five are revised today there too, after the
  // save's re-derive from the logs (Dec 10 2026: it dropped pages caught up from a missed day, checklistCatchUp).
  const { lastRevisedInput } = h.mods.require<typeof import('../../../src/lib/lastRevised')>('src/lib/lastRevised');
  await h.idle(1500);
  expect(pagesRange(587, 596).map((p) => lastRevisedInput(h.app.user, h.app.pages, '2026-11-03').last(p))).toEqual(pagesRange(587, 596).map(() => '2026-11-03'));
  await h.close();

  const app = await phone.open(activityStack);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => app.screen.queryByTestId('activity-blocks-views') != null, 'Activity');
  await tap(app, 'pill-insights');
  // Ten pages revised today: the five of today and the five ahead.
  await untilReads(app, 'insights-coverage-figure', '43% 10 of 23 memorized pages in 30 days');
  await untilReads(app, 'juz-tile-30', 'Juz 30, 10 of 23 pages revised, the rest not revised yet');
  await tap(app, 'pill-page');
  await untilReads(app, 'coverage-page-594', /, page 594, revised this week$/);
  await untilReads(app, 'coverage-page-589', /, page 589, revised this week$/);
  await untilReads(app, 'coverage-page-597', /, page 597, not revised yet$/);
  // The juz sheet counts today once, for both.
  await tap(app, 'coverage-page-row-30');
  await untilReads(app, 'juz-sheet-headline', 'Last revised today', text);
  await app.close();
});
