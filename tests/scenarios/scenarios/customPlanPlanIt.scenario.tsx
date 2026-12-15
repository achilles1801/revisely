// "Plan it" on a custom plan (ACT-24). Majd, Nov 8 2026: "i think it should be a temp change by default
// with the option to make it a perm change in that users custom plan". It opened tomorrow's day of the
// plan with only the juz's pages (saving replaced that day in every cycle). Now it puts them first
// tomorrow, as on the other plans, and leaves the plan alone; "Add to plan" under "First tomorrow" is the
// deliberate second step: tomorrow's day of the plan with the pages added to it, saved from the plan. As 1.0.5 ships it,
// from the one Activity tab's Coverage page, the shelf (ACT-60), whose "Revise these first tomorrow" does the same.

import { pagesRange } from '../harness/account';
import { addDays, scenarioPhone } from '../harness/testScenario';
import { activityStack } from '../harness/screens';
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

it('[ACT-24] [ACT-60] On a custom plan, Coverage’s “Revise these first tomorrow” puts the late pages first tomorrow and leaves the plan as it is; “Add to plan” opens tomorrow’s day with the pages added', async () => {
  const { phone, app: home, D } = await scenarioPhone('custom-reverse');
  await home.close();
  const app = await phone.open(activityStack);
  await app.until(() => app.app.user?.customPlan != null, 'the account');
  // The plan goes round in 8 days, from 604 down, four pages a day; its first two days (604–598) were revised. The rest, logged
  // as revised elsewhere (ACT-15): 590–597 nine days ago, the day after they were memorized, and 582–589 yesterday. Every page
  // has gone round once, so the first time round is over (a page not revised yet in it is never late), and 590–597 have waited
  // longer than the plan takes to go round: late (ACT-60), 8 of 23, so the shelf's one action is to put them first tomorrow (with
  // over half late it would be Start with today's pages).
  const late = pagesRange(590, 597);
  const { queueChange } = app.mods.require<typeof import('../../../src/lib/offline/queue')>('src/lib/offline/queue');
  const { manualRevisionItem } = app.mods.require<typeof import('../../../src/lib/manualRevision')>('src/lib/manualRevision');
  for (const [day, pages] of [[addDays(D, -9), late], [addDays(D, -1), pagesRange(582, 589)]] as const) {
    await app.act(async () => {
      await queueChange({ kind: 'revision.add', item: manualRevisionItem({ uid: app.uid, day, now: Date.now(), pages: [...pages], minutes: null }) });
    });
  }
  await app.untilSynced();
  await app.act(async () => {
    await app.app.refreshPageStates?.();
  });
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
  const words = () => String(app.screen.queryByTestId('shelf-words')?.props.accessibilityLabel ?? '');
  try {
    await app.until(() => app.screen.queryByTestId('shelf-first-tomorrow') != null, 'Revise these first tomorrow');
  } catch (e) {
    throw new Error(`${(e as Error).message}\nthe shelf says: "${words()}"; its action: ${app.screen.queryByTestId('shelf-start-today') ? 'Start with today' : 'none'}`);
  }
  await tap(app, 'shelf-first-tomorrow');
  await app.until(() => app.app.user?.carryOver?.day === addDays(D, 1), 'the late pages to go first tomorrow');
  await app.untilSynced();

  // Temporary: first tomorrow, as on every plan; the plan itself is as it was, and no editor opened.
  expect(app.app.user!.carryOver).toMatchObject({ day: addDays(D, 1), source: 'insights' });
  expect([...app.app.user!.carryOver!.pages].sort((x, y) => x - y)).toEqual(late);
  expect(app.app.user!.customPlan).toEqual(planBefore);
  expect(nav.current.getCurrentRoute()?.name).toBe('ActivitySection');
  await app.until(() => app.screen.queryByTestId('shelf-first-tomorrow-done') != null, 'First tomorrow ✓');

  // Permanent, only when chosen: tomorrow's day of the plan (PlanDayEdit, index 1) with the late pages added
  // after its own pages, and a line saying it is every cycle.
  await tap(app, 'shelf-first-tomorrow-add-to-plan');
  await app.until(() => nav.current.getCurrentRoute()?.name === 'PlanDayEdit', 'tomorrow’s day of the plan');
  const { params } = nav.current.getCurrentRoute();
  expect(params.dayIndex).toBe(1);
  expect(params.basePages.length).toBeGreaterThan(0);
  expect(params.basePages.length).toBeGreaterThan(0);
  expect(params.initialPages.slice(0, params.basePages.length)).toEqual(params.basePages);
  // After its own pages, the late ones: every one of them, and nothing else.
  expect(new Set(params.initialPages)).toEqual(new Set([...params.basePages, ...late]));
  expect(params.note).toMatch(/every cycle\.$/);
  // Still nothing saved: the plan changes only when the plan is saved.
  expect(app.app.user!.customPlan).toEqual(planBefore);
  await app.close();
});
