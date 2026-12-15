// Activity shows a change as soon as the server has it, and pull to refresh reads everything again (ACT-27).
// Majd, Nov 9 2026: "i keep revising ahead and i dont see the percentage or x of y memorized pages … get
// updated at all … i just closed the app and reopened and it updated but shouldnt this update whenever a user
// scrolls down to refresh the page". Overview and Insights read their items when the screen gained focus, and
// never when the outbox sent a change later; their pull to refresh reloaded readings and notes, not the items. As 1.0.5
// ships it: the one tab (ACT-35), its week, and a section's own page (Coverage's, whose cycle line reads the items, ACT-71).

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { Home, activityStack, flatText, homeStack } from '../harness/screens';
import { setServerDoc } from '../harness/serverDocs';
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
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/\u00a0/g, ' ') : null;
};
const cycle = (app: OpenApp) => text(app, 'shelf-cycle') ?? '';
const week = (app: OpenApp) => text(app, 'calendar-week-line') ?? '';

it('[ACT-27] [AHEAD-6] Coverage’s page shows a revise-ahead saved while it is open, and Activity’s pull to refresh reads what the server has', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  // Juz 30, five pages a day from Monday 2: 587–591 on the 3rd, 592–596 on the 4th.
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);

  setNow('2026-11-03 09:00');
  const h = await phone.open(homeStack);
  const home = new Home(h);
  await home.ready();
  const session = await home.startSession();
  await session.swipeThrough(5);
  await session.back();
  await h.untilSynced();
  await h.close();

  const app = await phone.open(activityStack);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => app.screen.queryByTestId('activity-blocks-views') != null, 'Activity');
  await tap(app, 'insights-row-coverage');
  await app.until(() => /^This cycle: 5 of 23 pages\b/.test(cycle(app)), `today’s five pages in the cycle (it says "${cycle(app)}")`);

  // Keep going, saved as the session saves it, while Coverage's page stays on screen (no focus, no remount).
  await app.act(() =>
    app.app.addLog({
      date: '2026-11-03',
      assignedPages: pagesRange(587, 591),
      pagesRevised: pagesRange(592, 596),
      pagesSkipped: [],
      weaknessUpdates: [],
      durationMinutes: 4,
      ahead: { '2026-11-04': pagesRange(592, 596) },
    }),
  );
  await app.untilSynced();
  await app.until(() => /^This cycle: 10 of 23 pages\b/.test(cycle(app)), `the five ahead in the cycle, with the page still open (it says "${cycle(app)}")`);
  await app.act(async () => {
    nav.current.goBack();
  });
  await app.until(() => app.screen.queryByTestId('activity-section') == null && app.screen.queryByTestId('calendar-week-line') != null, 'back on Activity');
  // The week counts from the first revision, today.
  await app.until(() => /^1 of 1 day revised\b/.test(week(app)), `this week’s line (it says "${week(app)}")`);

  // Something the phone didn't send itself (another phone's session on Monday): only a pull reads it.
  await setServerDoc(`users/${uid}/revisions/2026-11-02`, {
    id: '2026-11-02',
    uid,
    day: '2026-11-02',
    countsFor: '2026-11-02',
    occurredAt: Date.parse('2026-11-03T03:00:00Z'),
    source: 'session',
    pages: pagesRange(582, 586),
    skipped: [],
    assigned: pagesRange(582, 586),
    minutes: null,
    recordings: [],
  });
  await app.idle(300);
  expect(week(app)).toMatch(/^1 of 1 day revised\b/);
  const scroll = app.screen.getByTestId('activity-v2');
  await app.act(async () => {
    await scroll.props.refreshControl.props.onRefresh();
  });
  await app.until(() => /^2 of 2 days revised\b/.test(week(app)), `the pull to read the server’s new item (it says "${week(app)}")`);
  // The spinner has ended, on a ground that lets Home's glow through (as Home's).
  expect(app.screen.getByTestId('activity-v2').props.refreshControl.props.refreshing).toBe(false);
  await app.close();
});
