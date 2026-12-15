// How long since each part was revised, as 1.0.5 ships it: the one tab has no Gaps section (ACT-28), and what it was for is
// Coverage's page, the shelf, with Last revised behind its list button (ACT-60, ACT-30). Both count by the revision day the
// app files sessions on (DAY-2: from midnight until Fajr it is still the day before). Majd, Nov 16 2026: "the last time i
// revised was last week but other than looking at consistency there's no real metric for tracking that consistency". And a
// day-old account (ACT-31; Majd, Nov 20 2026: "there's just a dot on that graph and literally it makes no sense").

import { CITIES, newAccount, pagesRange } from '../harness/account';
import { MINUTE, setNow, setZone, ZONES } from '../harness/clock';
import { Home, activityStack, flatText, homeStack } from '../harness/screens';
import { Phone, type OpenApp } from '../harness/phone';
import { fajrOn } from './dayWeeks';

const label = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID)?.props.accessibilityLabel as string | undefined;

/** A session of today's five pages, opened from Home at `at`, swiped through and saved. */
async function revise(phone: Phone, at: string | Date): Promise<void> {
  setNow(at);
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await session.swipeThrough(5);
  await session.back();
  await app.untilSynced();
  await app.close();
}

const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/\u00a0/g, ' ') : null;
};
const navOf = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => shows(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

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

async function openActivity(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(activityStack);
  await app.until(() => app.app.user != null, 'the account');
  await app.act(async () => {
    navOf(app).navigate('Activity');
  });
  await app.until(() => shows(app, 'activity-sections-list'), 'Activity');
  return app;
}

it('[ACT-60] [ACT-30] [DAY-2] Coverage’s page counts by the revision day: a session after midnight, before Fajr, is the day before', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, {
    memorized: pagesRange(582, 604),
    user: { dailyPageCapacity: 5, fajrBoundaryEnabled: true, locationCoords: CITIES.chicago },
  });
  await first.close();

  // Monday 2 and Tuesday 3 November, then nothing until Saturday 7's revision day, revised at 4 a.m. on
  // Sunday 8, an hour before Fajr.
  await revise(phone, '2026-11-02 20:30');
  await revise(phone, '2026-11-03 09:00');
  const fajr = fajrOn('2026-11-08', { locationCoords: CITIES.chicago, fajrCalculationMethod: 'NorthAmerica' });
  await revise(phone, new Date(fajr.getTime() - 60 * MINUTE));

  // Monday 9 November, evening. No Gaps on the one tab: no row, and no section on Coverage's page.
  setNow('2026-11-09 20:00');
  const app = await openActivity(phone);
  expect(shows(app, 'insights-row-gaps')).toBe(false);
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'shelf-words'), 'the shelf');
  expect(shows(app, 'insights-gaps-summary')).toBe(false);
  expect(shows(app, 'insights-gaps-figure')).toBe(false);

  // The list button: Last revised (by juz, longest waiting first, for this visit). Pages, recent first: the ten pages
  // revised, newest at the top, each with its revision day.
  await tap(app, 'shelf-list');
  await app.until(() => shows(app, 'last-revised-unit'), 'Last revised');
  await pick(app, 'last-revised-unit', 'sheet-action-unit-page');
  await pick(app, 'last-revised-sort', 'sheet-action-sort-recent');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-row-page-\d+$/).length >= 10, 'the pages, recent first');
  const rows = app.screen.getAllByTestId(/^last-revised-row-page-\d+$/).slice(0, 10);
  const pages = rows.map((r) => Number(String(r.props.testID).split('-').pop()));
  const said = rows.map((r) => (label(app, r.props.testID) ?? '').replace(/\u00a0/g, ' '));
  const sorted = (ps: number[]) => [...ps].sort((x, y) => x - y);
  // The plan from Monday 2, five a day round 23 pages: Monday 582–586, Tuesday 587–591, and Saturday (its sixth day)
  // 584–588, which takes back two of Monday's and two of Tuesday's. Saturday's were revised at 4 a.m. on Sunday, and are
  // Saturday's, two days ago (one, had the session counted for Sunday).
  expect(sorted(pages.slice(0, 5))).toEqual(pagesRange(584, 588));
  for (const l of said.slice(0, 5)) expect(l).toMatch(/\b7 Nov · 2 days ago\b/);
  expect(said.filter((l) => /\b8 Nov\b|yesterday/i.test(l))).toEqual([]);
  expect(sorted(pages.slice(5, 8))).toEqual([589, 590, 591]);
  for (const l of said.slice(5, 8)) expect(l).toMatch(/\b3 Nov\b/);
  expect(sorted(pages.slice(8, 10))).toEqual([582, 583]);
  for (const l of said.slice(8, 10)) expect(l).toMatch(/\b2 Nov\b/);
  const saturday = pages[0];

  // A page opens the reader there.
  await tap(app, `last-revised-row-page-${saturday}`);
  await app.until(() => navOf(app).getCurrentRoute()?.name === 'QuranReader', 'the reader');
  expect(navOf(app).getCurrentRoute().params).toMatchObject({ pageNumber: saturday });
  await app.close();
});

it('[ACT-31] a day-old account: the week counts from its first day, "1 of 1 day revised", and there is no Gaps to say nothing', async () => {
  // Majd's account, reset on the evening of 19 November and revised once.
  setZone(ZONES.chicago);
  setNow('2026-11-19 21:03');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5, smartTrackingEnabled: false } });
  await first.close();
  await revise(phone, '2026-11-19 21:10');

  setNow('2026-11-19 21:40');
  const app = await openActivity(phone);
  // This week (Sunday 15 to Saturday 21): one day of one, never "1 of 5" with the four days before the account missed.
  await app.until(() => /^1 of 1 day revised\b/.test(text(app, 'calendar-week-line') ?? ''), `the week from the account’s first day (it says "${text(app, 'calendar-week-line')}")`);
  // Today's five revised.
  await app.until(() => text(app, 'preview-ring-figure') === '5 of 5 revised', 'today’s ring');
  // No Gaps anywhere on the tab, so no chart that says nothing.
  expect(shows(app, 'insights-row-gaps')).toBe(false);
  expect(shows(app, 'insights-gaps-summary')).toBe(false);
  await app.close();
});
