// "Plan it" on a custom plan (ACT-24). Majd, Nov 8 2026: "i think it should be a temp change by default
// with the option to make it a perm change in that users custom plan". It opened tomorrow's day of the
// plan with only the juz's pages (saving replaced that day in every cycle). Now it puts them first
// tomorrow, as on the other plans, and leaves the plan alone; "Add to plan" under "First tomorrow" is the
// deliberate second step: tomorrow's day of the plan with the pages added to it, saved from the plan. As 1.0.5 ships it,
// from the one Activity tab's Coverage page, the shelf (ACT-60), whose "Revise these first tomorrow" does the same.

import { pagesRange } from '../harness/account';
import { addDays, scenarioPhone } from '../harness/testScenario';
import { activityStack } from '../harness/screens';
import { setServerDoc } from '../harness/serverDocs';
import type { OpenApp } from '../harness/phone';

async function tap(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  const el = app.screen.getByTestId(testID);
  await app.act(async () => {
    fireEvent.press(el);
  });
  await app.idle(50);
}

it('[ACT-24] [ACT-60] On a custom plan, Coverage’s “Revise these first tomorrow” puts the late juz first tomorrow and leaves the plan as it is; “Add to plan” opens tomorrow’s day with the pages added', async () => {
  const { phone, app: home, D } = await scenarioPhone('custom-reverse');
  await home.close();
  const app = await phone.open(activityStack);
  await app.until(() => app.app.user?.customPlan != null, 'the account');
  // Juz 29 memorized and untouched for 40 days: the shelf's one late juz (ACT-60). Its last revision is a session's
  // item 40 days ago (a page never revised on an account this young is only "not revised yet", ACT-25). Juz 30, the plan's,
  // revised yesterday in full, so nothing else is late and the shelf's one action is for Juz 29's 20 pages.
  const juz29 = pagesRange(562, 581);
  const juz30 = pagesRange(582, 604);
  const oldDay = addDays(D, -40);
  const old = `${oldDay}T10:00:00.000Z`;
  await setServerDoc(`users/${app.uid}/revisions/${oldDay}`, {
    id: oldDay,
    uid: app.uid,
    day: oldDay,
    countsFor: oldDay,
    occurredAt: Date.parse(old),
    source: 'session',
    pages: juz29,
    skipped: [],
    assigned: juz29,
    minutes: 30,
    recordings: [],
  });
  await app.act(() =>
    app.app.updatePages(
      app.app.pages.map((p) =>
        juz29.includes(p.pageNumber)
          ? { ...p, status: 'memorized', dateMemorized: addDays(D, -60), lastRevisedDate: old }
          : juz30.includes(p.pageNumber)
            ? { ...p, lastRevisedDate: `${addDays(D, -1)}T10:00:00.000Z` }
            : p,
      ),
      [...juz29, ...juz30],
    ),
  );
  await app.untilSynced();
  const planBefore = JSON.parse(JSON.stringify(app.app.user!.customPlan));

  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => app.screen.queryByTestId('activity-blocks-views') != null, 'Activity');
  // The one Activity tab: Coverage's row opens the shelf.
  await tap(app, 'insights-row-coverage');
  await app.until(() => app.screen.queryByTestId('shelf-words') != null, 'the shelf');
  await tap(app, 'shelf-first-tomorrow');
  await app.until(() => app.app.user?.carryOver?.day === addDays(D, 1), 'Juz 29 to go first tomorrow');
  await app.untilSynced();

  // Temporary: first tomorrow, as on every plan; the plan itself is as it was, and no editor opened.
  expect(app.app.user!.carryOver).toMatchObject({ day: addDays(D, 1), pages: juz29, source: 'insights' });
  expect(app.app.user!.customPlan).toEqual(planBefore);
  expect(nav.current.getCurrentRoute()?.name).toBe('ActivitySection');
  await app.until(() => app.screen.queryByTestId('shelf-first-tomorrow-done') != null, 'First tomorrow ✓');

  // Permanent, only when chosen: tomorrow's day of the plan (PlanDayEdit, index 1) with Juz 29 added
  // after its own pages, and a line saying it is every cycle.
  await tap(app, 'shelf-first-tomorrow-add-to-plan');
  await app.until(() => nav.current.getCurrentRoute()?.name === 'PlanDayEdit', 'tomorrow’s day of the plan');
  const { params } = nav.current.getCurrentRoute();
  expect(params.dayIndex).toBe(1);
  expect(params.basePages.length).toBeGreaterThan(0);
  expect(params.initialPages).toEqual([...params.basePages, ...juz29]);
  expect(params.note).toMatch(/every cycle\.$/);
  // Still nothing saved: the plan changes only when the plan is saved.
  expect(app.app.user!.customPlan).toEqual(planBefore);
  await app.close();
});
