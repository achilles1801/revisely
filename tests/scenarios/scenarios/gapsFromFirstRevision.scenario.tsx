// Consistency counts from the first revision (BEHAVIOUR.md ACT-31). Found on the pictures of Nov 29 2026: an account made on 1
// March and first revised on the 9th had eight days in a row marked "One day missed". The real Activity screen in Revisely Dev,
// against the emulators. (Gaps, in the store app: insightsGaps.scenario.)

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { setServerDoc, timestamp } from '../harness/serverDocs';

const TODAY = '2026-11-28';
const shift = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** Every day from `from` to `to`, but those in `off` and between its pairs. */
const daysBut = (from: string, to: string, off: [string, string][]) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) if (!off.some(([a, b]) => a <= d && d <= b)) out.push(d);
  return out;
};

async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/\u00a0/g, ' ') : null;
};
/** An account made on `made`, revised by hand on `days` (Revised items, as the day's + writes). */
async function account(made: string, days: string[]): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`${made} 12:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(602, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);
  await Promise.all(
    days.map((day) =>
      setServerDoc(`users/${uid}/revisions/manual-${day}`, {
        id: `manual-${day}`,
        uid,
        day,
        countsFor: day,
        occurredAt: Date.parse(`${day}T18:00:00Z`),
        source: 'manual',
        pages: [602, 603, 604],
        skipped: [],
        assigned: [],
        minutes: null,
        recordings: [],
      }),
    ),
  );
  const last = days[days.length - 1];
  for (const p of [602, 603, 604]) await setServerDoc(`users/${uid}/pages/${p}`, { lastRevisedAt: timestamp(`${last}T18:00:00.000Z`) });
  setNow(`${TODAY} 13:00`);
  return phone;
}

function devActivity(mods: Booted) {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  return activityStack(mods);
}

async function openActivity(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(devActivity);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => shows(app, 'activity-blocks-views'), 'Activity');
  return app;
}
const openRow = async (app: OpenApp, row: string) => {
  await tap(app, row);
  await app.until(() => shows(app, 'activity-section'), 'the section’s page');
};

it('[ACT-31] [ACT-43] the days before the first revision aren’t missed: the row and Consistency’s page count from it', async () => {
  // Made on 1 November, first revised on the 9th: 20 days to the 28th, two of them a gap (17–18) and none missed alone.
  const phone = await account('2026-11-01', daysBut('2026-11-09', TODAY, [['2026-11-17', '2026-11-18']]));
  const app = await openActivity(phone);
  // It read "of 28 days".
  await app.until(() => /18/.test(text(app, 'insights-row-consistency') ?? ''), 'Consistency’s row');
  expect(text(app, 'insights-row-consistency')).toMatch(/18\s*of 20 days/);

  await openRow(app, 'insights-row-consistency');
  await app.until(() => text(app, 'consistency-revising-hero-unit') === 'of 20 days', 'Consistency from the first revision');
  expect(text(app, 'consistency-revising-hero-value')).toBe('18');
  expect(text(app, 'consistency-revising-hero-line')).toMatch(/Since 9 November$/);
  // The week of the first revision is the first on the chart: of its days from the 9th, none missed.
  await tap(app, 'consistency-weeks-chart-bar-2026-11-08');
  expect(text(app, 'consistency-weeks-line')).toBe('Week of 8 Nov · 6 of 6 days');
  expect(shows(app, 'consistency-weeks-chart-bar-2026-11-01')).toBe(false);
  await tap(app, 'pill-reading');
  await app.until(() => text(app, 'consistency-reading-hero-unit') === 'of 20 days read', 'Reading from the same day');
  await app.close();
});
