// A day finished after one of its pages was revised ahead the day before (BEHAVIOUR.md ACT-32, AHEAD-2; Majd, Dec 14 2026:
// "it says 9/10 which is technically correct because i only had 9 left today since i revised ahead yesterday but reading
// 9/10 makes it seem like i missed a page today"). The page counts for its day: Activity reads the day as done everywhere
// it shows it, and says which page was revised ahead, and when.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { ActivityDayView, activityStack, flatText, Home, homeStack } from '../harness/screens';
import { Phone, type OpenApp } from '../harness/phone';

// Five a day from Monday Nov 2 2026: Mon 1–5, Tue 6–10.
const TUE = '2026-11-03';

const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};

it('[ACT-32] [AHEAD-2] a day finished after one of its pages was revised ahead: 5 of 5, its ring full, in the week, its card and the day; the card names the page revised ahead', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);

  // Monday: its five, then Keep going and the first of Tuesday's, 6.
  setNow('2026-11-02 21:00');
  const h = await phone.open(homeStack);
  const monHome = new Home(h);
  await monHome.ready();
  const mon = await monHome.startSession();
  await mon.swipeThrough(5);
  await mon.keepGoing();
  await mon.check();
  await mon.back();
  await h.untilSynced();
  await h.close();

  // Tuesday: the four left, 7–10.
  setNow('2026-11-03 18:00');
  const app = await phone.open(activityStack);
  // Revisely Dev's one Activity tab, with the week and the picked day's card (ACT-35), as on Majd's phone.
  app.mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  app.mods.require<{ setJournalDesignReleasedForTests: (on: boolean) => void }>('src/lib/release/journalDesign').setJournalDesignReleasedForTests(true);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const home = new Home(app);
  await home.ready();
  const tue = await home.startSession();
  expect(tue.pages()).toEqual(pagesRange(6, 10));
  await tue.swipeThrough(tue.pages().length - tue.pages().indexOf(tue.current()!));
  await tue.back();
  await app.untilSynced();
  // Its session revised the four (6 isn't revised twice), and the day is done.
  expect(app.app.logs.find((l) => l.date === TUE)?.pagesRevised.sort((a, b) => a - b)).toEqual([7, 8, 9, 10]);
  expect(home.title()).toMatch(/^Done/);

  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => app.screen.queryByTestId('activity-blocks-views') != null, 'Activity');
  // The week: Tuesday's disc full, as Monday's. It read 80 percent.
  const cell = (d: string) => app.screen.queryByTestId(`calendar-day-${d}`)?.props.accessibilityLabel as string | undefined;
  await app.until(() => /revised \d+ percent/.test(cell(TUE) ?? ''), 'Tuesday revised in the week');
  expect(cell(TUE)).toContain('revised 100 percent');
  // Its card: 5 of 5 (it read 4 of 5), its pages, and the one revised ahead on Monday.
  await app.until(() => text(app, 'preview-ring-figure') != null, 'the day’s card');
  expect(text(app, 'preview-ring-figure')).toBe('5 of 5 revised');
  expect(text(app, 'preview-extra-ahead-text')).toBe('1 page revised ahead on Monday');

  // The day itself: 5 of 5, every page of its strip revised, and its line names the page revised ahead.
  const day = new ActivityDayView(app);
  await day.open(TUE);
  await app.until(() => app.screen.queryByTestId('activity-block-revised') != null, 'the Revised block');
  await app.until(() => app.screen.queryAllByTestId('activity-done-ahead').length === 1, 'the line for the page revised ahead');
  const block = text(app, 'activity-block-revised') ?? '';
  expect(block).toContain('5 of 5');
  expect(block).not.toContain('4 of 5');
  expect(block).not.toMatch(/not (revised|reached)/);
  expect(text(app, 'activity-done-ahead')).toMatch(/^Done ahead on Monday 2 November: /);
  await app.close();
});

// The paths around it (Majd, Dec 14 2026: "please ensure we account for all these different types of edge cases we should
// genuinely think through them all and all possible paths"; ~/Documents/revisely-handoffs/revise-ahead-matrix.md).

/** A new account, five a day from Monday Nov 2 (`memorized` its pages), and a tester, for Revisely Dev's one Activity tab. */
async function account(memorized = pagesRange(1, 20)): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized, user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);
  return phone;
}

/** Monday at 21:00: its five, then Keep going and `n` of Tuesday's (6, 7, …). */
async function mondayThenAhead(phone: Phone, n: number): Promise<void> {
  setNow('2026-11-02 21:00');
  const h = await phone.open(homeStack);
  const home = new Home(h);
  await home.ready();
  const mon = await home.startSession();
  await mon.swipeThrough(5);
  await mon.keepGoing();
  await mon.swipeThrough(n);
  await mon.back();
  await h.untilSynced();
  await h.close();
}

/** Activity's one tab (Revisely Dev's, as on Majd's phone), today picked. */
async function openActivity(app: OpenApp): Promise<void> {
  app.mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  app.mods.require<{ setJournalDesignReleasedForTests: (on: boolean) => void }>('src/lib/release/journalDesign').setJournalDesignReleasedForTests(true);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => app.screen.queryByTestId('activity-blocks-views') != null, 'Activity');
}

const cellOf = (app: OpenApp, d: string) => app.screen.queryByTestId(`calendar-day-${d}`)?.props.accessibilityLabel as string | undefined;

it('[ACT-32] [AHEAD-2] a day done ahead whole, never opened: done in Activity, 5 of 5, not empty', async () => {
  const phone = await account();
  await mondayThenAhead(phone, 5);

  setNow('2026-11-03 18:00');
  const app = await phone.open(activityStack);
  await openActivity(app);
  // Tuesday's disc full; its card 5 of 5, all of them revised ahead on Monday. It was empty: no session of its own.
  await app.until(() => /revised \d+ percent/.test(cellOf(app, TUE) ?? ''), 'Tuesday revised in the week');
  expect(cellOf(app, TUE)).toContain('revised 100 percent');
  await app.until(() => text(app, 'preview-ring-figure') != null, 'the day’s card');
  expect(text(app, 'preview-ring-figure')).toBe('5 of 5 revised');
  expect(text(app, 'preview-extra-ahead-text')).toBe('5 pages revised ahead on Monday');
  expect(text(app, 'calendar-week-line')).toMatch(/^2 of 2 days revised/);

  const day = new ActivityDayView(app);
  await day.open(TUE);
  await app.until(() => text(app, 'activity-block-revised')?.includes('5 of 5') === true, 'the day’s Revised figure');
  expect(text(app, 'activity-done-ahead')).toMatch(/^Done ahead on Monday 2 November: /);
  await app.close();
});

it('[ACT-32] [AHEAD-2] today before its session, with a page revised ahead of it: 1 of 5, not 0 of 5 or nothing', async () => {
  const phone = await account();
  await mondayThenAhead(phone, 1);

  setNow('2026-11-03 09:00');
  const app = await phone.open(activityStack);
  await openActivity(app);
  await app.until(() => text(app, 'preview-ring-figure') != null, 'today’s card');
  expect(text(app, 'preview-ring-figure')).toBe('1 of 5 revised');
  expect(text(app, 'preview-extra-ahead-text')).toBe('1 page revised ahead on Monday');
  expect(cellOf(app, TUE)).toContain('revised 20 percent');
  // Wednesday, after today, shows nothing yet.
  expect(cellOf(app, '2026-11-04')).not.toMatch(/revised/);
  await app.close();
});

it('[ACT-32] [AHEAD-4] [SCHED-5] a page memorized in between moves a page revised ahead onto a later day: that day still reads done', async () => {
  // 1–8, 582–590, 595–604, five a day from Nov 2: on Nov 4, 584–588; Nov 5, 589 590 595 596 597; Nov 6 from 598.
  const phone = await account([...pagesRange(1, 8), ...pagesRange(582, 590), ...pagesRange(595, 604)]);
  // Nov 4: its five, then all of Nov 5's with Keep going.
  setNow('2026-11-04 20:00');
  let app = await phone.open(homeStack);
  let home = new Home(app);
  await home.ready();
  const s = await home.startSession();
  await s.swipeThrough(5);
  await s.keepGoing();
  await s.swipeThrough(5);
  await s.back();
  await app.untilSynced();
  // 592 memorized: it lands in Nov 5, and 597, revised ahead for Nov 5, moves on to Nov 6.
  const page = app.app.pages.find((p) => p.pageNumber === 592)!;
  await app.act(async () => {
    await app.app.updatePages([{ ...page, status: 'memorized', dateMemorized: new Date().toISOString() }], [592]);
  });
  await app.untilSynced();
  await app.idle(800);
  await app.close();

  // Nov 5: the new page. Nov 6: what is left, 598–601.
  for (const at of ['2026-11-05 20:00', '2026-11-06 20:00']) {
    setNow(at);
    app = await phone.open(homeStack);
    home = new Home(app);
    await home.ready();
    const session = await home.startSession();
    await session.swipeThrough(session.pages().length - session.pages().indexOf(session.current()!));
    await session.back();
    await app.untilSynced();
    expect(home.title()).toMatch(/^Done/);
    await app.close();
  }

  setNow('2026-11-06 21:00');
  app = await phone.open(activityStack);
  await openActivity(app);
  // Nov 6 holds 597, revised ahead on the 4th (for the 5th): it counts here, as Home counted it. It read 4 of 5.
  await app.until(() => text(app, 'preview-ring-figure') != null, 'today’s card');
  expect(text(app, 'preview-ring-figure')).toBe('5 of 5 revised');
  expect(text(app, 'preview-extra-ahead-text')).toBe('1 page revised ahead on Wednesday');
  expect(cellOf(app, '2026-11-05')).toContain('revised 100 percent');
  expect(cellOf(app, '2026-11-06')).toContain('revised 100 percent');
  await app.close();
});
