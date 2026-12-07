// Consistency, "Week rings" (BEHAVIOUR.md ACT-69, ACT-70; Revisely Dev; Majd, Dec 7 2026: "idek what 2 of 2 days even means"): the
// real Activity screen and Consistency's own page against the emulators, with Settings › Testing's pick on Week rings. With nothing
// revised; and with a few weeks, a break and today: this week's ring and its days, the days in a row and the usual week in plain words,
// the weeks before as rings to tap, Reading the same way.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { setServerDoc } from '../harness/serverDocs';

const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};
const label = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID)?.props.accessibilityLabel as string | undefined;
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => shows(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

/** An account made on `made`, juz 30 memorized, five pages revised on each of `days`. */
async function account(made: string, days: string[], now: string): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`${made} 12:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);
  await Promise.all(
    days.map((day) =>
      setServerDoc(`users/${uid}/revisions/${day}`, {
        id: day,
        uid,
        day,
        countsFor: day,
        occurredAt: Date.parse(`${day}T18:00:00Z`),
        source: 'session',
        pages: [582, 583, 584, 585, 586],
        skipped: [],
        assigned: [582, 583, 584, 585, 586],
        minutes: 12,
        recordings: [],
      }),
    ),
  );
  setNow(now);
  return phone;
}

function devActivity(mods: Booted) {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  // Settings › Testing › Consistency: Week rings.
  mods.require<{ setConsistencyVariantForTests: (id: string | undefined) => void }>('src/lib/release/consistencyVariant').setConsistencyVariantForTests('rings');
  return activityStack(mods);
}

async function consistency(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(devActivity);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await tap(app, 'insights-row-consistency');
  await app.until(() => shows(app, 'consistency-rings-revising'), 'Week rings');
  return app;
}

it('[ACT-69] [ACT-70] Settings › Testing’s pick shows Week rings; with nothing revised: this week’s ring empty, no number to puzzle over, and it says so', async () => {
  const phone = await account('2026-11-02', [], '2026-11-03 09:00');
  const app = await consistency(phone);
  expect(text(app, 'rings-week-name')).toBe('This week');
  expect(text(app, 'rings-count')).toBe('0');
  expect(text(app, 'rings-unit')).toBe('days');
  expect(text(app, 'rings-streak')).toBe('Nothing revised yet');
  expect(shows(app, 'rings-usual')).toBe(false);
  // One week: no row of weeks.
  expect(shows(app, 'rings-weeks')).toBe(false);
  // Today's letter, said; the days to come, said.
  expect(label(app, 'rings-day-2026-11-03')).toBe('Today, not revised');
  expect(label(app, 'rings-day-2026-11-05')).toMatch(/still to come$/);
  await app.close();
});

it('[ACT-70] Week rings with a few weeks, a break and today: the days in a row and the usual week in words, a past week tapped, Reading the same way', async () => {
  // Five days the week of 4 October, three the week after, three weeks with nothing, and today, Monday 2 November.
  const phone = await account(
    '2026-10-04',
    ['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09', '2026-10-12', '2026-10-13', '2026-10-14', '2026-11-02'],
    '2026-11-02 19:00',
  );
  const app = await consistency(phone);
  await app.until(() => text(app, 'rings-count') === '1', 'today in this week’s ring');
  expect(text(app, 'rings-week-name')).toBe('This week');
  expect(text(app, 'rings-unit')).toBe('day');
  expect(text(app, 'rings-streak')).toBe('Revised today');
  // The whole weeks so far: 3, 0, 0, 0 — mostly nothing, so it says since when instead.
  expect(text(app, 'rings-usual')).toBe('Since 5 October');
  expect(label(app, 'rings-day-2026-11-02')).toBe('Today, revised');
  expect(label(app, 'rings-day-2026-11-01')).toBe('Sunday 1 November, not revised');
  // The weeks, back to his first: five rings, months under the first of each.
  expect(['2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01'].map((w) => shows(app, `rings-week-${w}`))).toEqual([true, true, true, true, true]);
  expect(label(app, 'rings-week-2026-10-04')).toBe('Week of 4 October, 5 days revised');
  // A past week tapped: the big ring is that week.
  await tap(app, 'rings-week-2026-10-04');
  expect(text(app, 'rings-week-name')).toBe('Week of 4 October');
  expect(text(app, 'rings-count')).toBe('5');
  expect(label(app, 'rings-day-2026-10-04')).toBe('Sunday 4 October, before you began');
  expect(label(app, 'rings-day-2026-10-05')).toBe('Monday 5 October, revised');
  // This week again.
  await tap(app, 'rings-week-2026-11-01');
  expect(text(app, 'rings-week-name')).toBe('This week');

  // Reading: nothing read.
  await tap(app, 'pill-reading');
  await app.until(() => shows(app, 'consistency-rings-reading'), 'Reading');
  expect(text(app, 'rings-streak')).toBe('Nothing read yet');
  expect(text(app, 'rings-count')).toBe('0');
  await app.close();
});
