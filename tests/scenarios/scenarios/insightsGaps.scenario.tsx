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

  // The list button: Last revised by juz. Juz 30's pages, each with its revision day.
  await tap(app, 'shelf-list');
  await tap(app, 'last-revised-row-juz-30');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-page-juz-30-/).length === 23, 'Juz 30’s pages');
  const said = new Map(
    app.screen.getAllByTestId(/^last-revised-page-juz-30-/).map((r) => [Number(String(r.props.testID).split('-').pop()), (label(app, r.props.testID) ?? '').replace(/\u00a0/g, ' ')]),
  );
  const on = (what: RegExp) => [...said].filter(([, l]) => what.test(l)).map(([p]) => p).sort((a, b) => a - b);
  // The plan from Monday 2, five a day round 23 pages: Monday 582–586, Tuesday 587–591, and Saturday (its sixth day)
  // 584–588, which takes back two of Monday's and two of Tuesday's. Saturday's were revised at 4 a.m. on Sunday, and are
  // Saturday's, two days ago (one, had the session counted for Sunday).
  expect(on(/\b7 Nov · 2 days ago\b/)).toEqual(pagesRange(584, 588));
  expect(on(/\b8 Nov\b|yesterday/i)).toEqual([]);
  expect(on(/\b2 Nov\b/)).toEqual([582, 583]);
  expect(on(/\b3 Nov\b/)).toEqual([589, 590, 591]);
  // The rest were memorized a week ago and never revised.
  expect(on(/Not revised yet/)).toEqual(pagesRange(592, 604));

  // A page opens the reader there.
  const saturday = on(/\b7 Nov\b/)[0];
  await tap(app, `last-revised-page-juz-30-${saturday}`);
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
