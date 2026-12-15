// Pages revised ahead are revised that day (AHEAD-6). Majd, Nov 9 2026, testing the release: "when i
// revise ahead, does that show up in coverage because i don't see it?" Coverage read each revision item by
// the day it is credited to, and skipped a credit for a later day: pages revised ahead with Keep going were
// missing from Coverage's figure and its views until their own day came. As 1.0.5 ships it: the one Activity tab's Coverage
// row, its shelf (ACT-60) and Last revised behind the shelf's list button (ACT-30).

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { Home, activityStack, flatText, homeStack } from '../harness/screens';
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
const text = (app: OpenApp, testID: string) => flatText(app.screen.getByTestId(testID)).replace(/\u00a0/g, ' ');

/** A chip's menu, then one of its rows; the menu gone before the next (one modal at a time, SHEET-1). */
async function pick(app: OpenApp, chip: string, row: string): Promise<void> {
  await tap(app, chip);
  await tap(app, row);
  await app.act(async () => {
    const { Modal } = app.mods.require<any>('react-native');
    app.screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });
  await app.idle(50);
}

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

it('[AHEAD-6] [ACT-60] [ACT-30] today’s pages and the next day’s revised ahead: Coverage counts both, and Last revised has both today', async () => {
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
  // Ten pages revised today, the five of today and the five ahead: Coverage's row, from the pages themselves (ACT-60).
  await untilReads(app, 'insights-row-coverage-figure', /^10\s*of 23 pages$/, text);
  await tap(app, 'insights-row-coverage');
  await app.until(() => app.screen.queryByTestId('shelf-words') != null, 'the shelf');
  // Its list: Last revised, by Pages, recent first. The ten revised today at the top, then the rest, not revised yet.
  await tap(app, 'shelf-list');
  await app.until(() => app.screen.queryByTestId('last-revised-unit') != null, 'Last revised');
  await pick(app, 'last-revised-unit', 'sheet-action-unit-page');
  await pick(app, 'last-revised-sort', 'sheet-action-sort-recent');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-row-page-\d+$/).length >= 11, 'the pages, recent first');
  const rows = app.screen.getAllByTestId(/^last-revised-row-page-\d+$/).slice(0, 11);
  const pages = rows.map((r) => Number(String(r.props.testID).split('-').pop()));
  const said = rows.map((r) => String(r.props.accessibilityLabel).replace(/\u00a0/g, ' '));
  expect([...pages.slice(0, 10)].sort((x, y) => x - y)).toEqual(pagesRange(587, 596));
  for (const l of said.slice(0, 10)) expect(l).toMatch(/\bToday\b/);
  expect(said[10]).toMatch(/Not revised yet/);
  await app.close();
});
