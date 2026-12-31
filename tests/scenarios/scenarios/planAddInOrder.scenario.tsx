// Pages added to a custom plan go where they belong in the mushaf (BEHAVIOUR.md MEM-5, MEM-6; Majd, Dec 30 2026: "yes").
// They went on tomorrow, wherever they belonged, so a revision jumped back tens of pages, then on again (a user report,
// Dec 2026). Through the real day of Activity and the real schedule editor; the pages here are made up.

import { newAccount, pagesRange, saveCustomPlan } from '../harness/account';
import { AddToDay, goBack } from '../harness/addToDay';
import { setNow, setZone, ZONES } from '../harness/clock';
import { ActivityDayView, Home, planStack } from '../harness/screens';
import { getServerDoc } from '../harness/serverDocs';
import { Phone, type OpenApp } from '../harness/phone';
import type { User, UserPage } from '../../../src/types';

const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;

async function press(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

/** A row's words, its lines one after the other (a date's, and a count's, held together by no-break spaces). */
const words = (app: OpenApp, testID: string) => String(app.screen.getByTestId(testID).props.accessibilityLabel ?? '').replace(/\u00a0/g, ' ');

async function planOf(memorized: number[], days: number[][]): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow('2026-11-02 18:00');
  const phone = new Phone();
  const app = await newAccount(phone, { memorized, user: { dailyPageCapacity: 10 } });
  await saveCustomPlan(app, days);
  await app.close();
  return phone;
}

/** The pages the session of `at` opens with, on a fresh start of the app. */
async function sessionOn(phone: Phone, at: string): Promise<number[]> {
  setNow(at);
  const app = await phone.open(planStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const pages = session.pages();
  await session.back();
  await app.close();
  return pages;
}

/** Taps Save in the schedule editor and waits for the plan on the server. */
async function save(app: OpenApp, days: number[][]): Promise<User> {
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByText('Save'));
  });
  await app.until(() => JSON.stringify(app.app.user?.customPlan?.days) === JSON.stringify(days), 'the plan saved');
  await app.untilSynced();
  return (await getServerDoc(`users/${app.uid}`)) as unknown as User;
}

it('[MEM-5] [MEM-6] memorized today and added from Activity: a new day where the pages belong, today as it was, tomorrow with them first, once, and the plan in order from then on', async () => {
  // Today 75–84, then 85–94, 50–59 and 60–69. Pages 70–74 belong after 69: at the end of the cycle, before today's.
  const phone = await planOf([...pagesRange(50, 69), ...pagesRange(75, 94)], [pagesRange(75, 84), pagesRange(85, 94), pagesRange(50, 59), pagesRange(60, 69)]);
  setNow('2026-11-02 20:00');
  const app = await phone.open(planStack);
  const day = new ActivityDayView(app);
  await day.open('2026-11-02');
  await new AddToDay(app).memorized(70, 74);
  await app.untilSynced();
  await day.waitMemorized();
  await press(app, 'activity-add-to-plan');

  // Add is open for them. Joining 60–69 would make the plan's biggest day, so the new day is first.
  await app.until(() => has(app, 'sheet-action-own'), 'Add, open');
  expect(app.screen.getAllByTestId(/^sheet-action-/).map((a) => a.props.testID)).toEqual(['sheet-action-own', 'sheet-action-join']);
  expect(words(app, 'sheet-action-own')).toBe('As a new day, The cycle becomes 5 days\nIn your revision from Friday 6 November\nAlso tomorrow, once: 15 pages that day');
  expect(words(app, 'sheet-action-join')).toBe('With the pages around them, 10 pages, then 15 pages\nIn your revision from Thursday 5 November\nAlso tomorrow, once: 15 pages that day');
  await press(app, 'sheet-action-own');
  await app.until(() => has(app, 'plan-tomorrow-too'), 'the switch');
  expect(app.screen.getByTestId('plan-tomorrow-too').props.value).toBe(true);
  expect(words(app, 'day-item-1')).toMatch(/10 pages, \+5 once$/);
  expect(has(app, 'plan-not-in-plan')).toBe(false);
  const saved = await save(app, [pagesRange(75, 84), pagesRange(85, 94), pagesRange(50, 59), pagesRange(60, 69), pagesRange(70, 74)]);
  // The plan was made today, so today has an entry of its own and tomorrow's pages wait beside it.
  expect(saved.carryOver?.next).toMatchObject({ day: '2026-11-03', pages: pagesRange(70, 74), source: 'insights' });
  // Back on the day: in the plan, so nothing more to add.
  await app.until(() => !has(app, 'activity-add-to-plan'), 'the offer to go');
  await goBack(app);
  await app.close();

  expect(await sessionOn(phone, '2026-11-02 21:00')).toEqual(pagesRange(75, 84));
  expect(await sessionOn(phone, '2026-11-03 20:00')).toEqual([...pagesRange(70, 74), ...pagesRange(85, 94)]);
  expect(await sessionOn(phone, '2026-11-04 20:00')).toEqual(pagesRange(50, 59));
  expect(await sessionOn(phone, '2026-11-05 20:00')).toEqual(pagesRange(60, 69));
  expect(await sessionOn(phone, '2026-11-06 20:00')).toEqual(pagesRange(70, 74));
  expect(await sessionOn(phone, '2026-11-07 20:00')).toEqual(pagesRange(75, 84));
});

it('[MEM-6] pages that belong inside today’s day, with today half done: today keeps its pages and what is revised, they join it from its next turn, and the switch off leaves tomorrow alone', async () => {
  const phone = await planOf([...pagesRange(50, 54), ...pagesRange(58, 70)], [[...pagesRange(50, 54), ...pagesRange(58, 62)], pagesRange(63, 70)]);
  setNow('2026-11-02 20:00');
  const app = await phone.open(planStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  expect(session.pages()).toEqual([...pagesRange(50, 54), ...pagesRange(58, 62)]);
  await session.swipeThrough(3);
  await session.back();
  await app.untilSynced();
  // Marked in Memorized pages: 55–57.
  const three = pagesRange(55, 57);
  await app.act(async () => {
    await app.app.updatePages(
      three.map((n) => ({ ...(app.app.pages.find((p) => p.pageNumber === n) as UserPage), status: 'memorized' as const, dateMemorized: new Date().toISOString() })),
      three,
    );
  });
  await app.untilSynced();
  const left = home.title();

  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('PlanEdit');
  });
  await press(app, 'plan-not-in-plan');
  await app.until(() => has(app, 'sheet-action-join'), 'Add');
  expect(has(app, 'sheet-action-own')).toBe(false);
  expect(words(app, 'sheet-action-join')).toBe('With the pages around them, 10 pages, then 13 pages\nIn your revision from Wednesday 4 November\nAlso tomorrow, once: 11 pages that day');
  await press(app, 'sheet-action-join');
  await app.until(() => has(app, 'plan-tomorrow-too'), 'the switch');
  expect(words(app, 'day-item-0')).toMatch(/13 pages, 3 of them from Wed,? 4 Nov$/);
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId('plan-tomorrow-too'), 'valueChange', false);
  });
  await save(app, [pagesRange(50, 62), pagesRange(63, 70)]);
  await app.until(() => has(app, 'v2-home') || home.title() != null, 'Home');
  expect(home.title()).toBe(left);
  await app.close();

  expect(await sessionOn(phone, '2026-11-02 21:00')).toEqual([...pagesRange(50, 54), ...pagesRange(58, 62)]);
  expect(await sessionOn(phone, '2026-11-03 20:00')).toEqual(pagesRange(63, 70));
  expect(await sessionOn(phone, '2026-11-04 20:00')).toEqual(pagesRange(50, 62));
});
