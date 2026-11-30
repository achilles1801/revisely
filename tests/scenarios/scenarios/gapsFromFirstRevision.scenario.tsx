// Gaps and Consistency count from the first revision (BEHAVIOUR.md ACT-31), a gap picked on Gaps' page stays that gap when the
// range changes (ACT-42), and its dates in Arabic are in one kind of digits. Found on the pictures of Nov 29 2026: an account
// made on 1 March and first revised on the 9th had eight days in a row marked "One day missed"; 18–21 Sep picked at 3 months
// filled 12–14 Jun at All time; and «18–٢١ سبتمبر». The real Activity screen in Revisely Dev, against the emulators.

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
/** The days on Gaps' grid, as drawn; the gap picked on it. */
const gridDays = (app: OpenApp) => app.screen.queryAllByTestId(/^insights-gaps-day-/).map((el) => (el.props.testID as string).slice('insights-gaps-day-'.length));
const gridDrawn = async (app: OpenApp) => {
  // A range whose days are being read first shows nothing (ACT-36): the grid is laid out once it is there to stay.
  await app.idle(400);
  await app.until(() => shows(app, 'insights-gaps-grid'), 'Gaps’ days');
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId('insights-gaps-grid'), 'layout', { nativeEvent: { layout: { width: 300, height: 0 } } });
  });
};
const picked = (app: OpenApp) =>
  app.screen
    .queryAllByTestId(/^insights-gaps-day-/)
    .filter((el) => el.props.accessibilityState?.selected === true)
    .map((el) => (el.props.testID as string).slice('insights-gaps-day-'.length));
const range = async (app: OpenApp, to: string) => {
  await tap(app, 'section-range');
  await tap(app, `sheet-action-range-${to}`);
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
const back = async (app: OpenApp) => {
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.goBack();
  });
  await app.until(() => !shows(app, 'activity-section'), 'the list');
};

it('[ACT-31] [ACT-42] [ACT-43] the days before the first revision aren’t missed: the rows, Gaps’ and Consistency’s pages count from it, All time too', async () => {
  // Made on 1 November, first revised on the 9th: 20 days to the 28th, two of them a gap (17–18) and none missed alone.
  const phone = await account('2026-11-01', daysBut('2026-11-09', TODAY, [['2026-11-17', '2026-11-18']]));
  const app = await openActivity(phone);
  // It read "of 28 days" and "1 gap since 1 November".
  await app.until(() => /18/.test(text(app, 'insights-row-consistency') ?? ''), 'Consistency’s row');
  expect(text(app, 'insights-row-consistency')).toMatch(/18\s*of 20 days/);
  expect(text(app, 'insights-row-gaps-line')).toBe('1 gap since 9 November · usually every day');

  await openRow(app, 'insights-row-gaps');
  for (const to of ['30', '90', 'all']) {
    await range(app, to);
    await app.idle(400);
    await app.until(() => /since 9 November/.test(text(app, 'insights-gaps-hero-unit') ?? ''), `Gaps at ${to}`);
    expect(text(app, 'insights-gaps-hero-line')).toContain('You revised on 18 of 20 days.');
    // No range before to compare with, and no day drawn before the first revision: nothing to call "One day missed".
    expect(shows(app, 'insights-gaps-hero-trend')).toBe(false);
    await gridDrawn(app);
    expect(gridDays(app)[0]).toBe('2026-11-09');
    expect(gridDays(app)).toHaveLength(20);
    expect(text(app, 'insights-gaps-days')).not.toContain('One day missed');
    expect(text(app, 'insights-gaps-days')).toContain('Every day, since 9 November');
  }
  await back(app);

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

it('[ACT-42] a picked gap stays the picked gap when the range changes, also once its days are read, and clears when it isn’t in the new range', async () => {
  // Three gaps: 3–6 July, 4–6 October and 10–12 November. At 30 days the last is the only one; at All time it is the third.
  const phone = await account(
    '2026-06-20',
    daysBut('2026-06-20', TODAY, [
      ['2026-07-03', '2026-07-06'],
      ['2026-10-04', '2026-10-06'],
      ['2026-11-10', '2026-11-12'],
    ]),
  );
  const app = await openActivity(phone);
  await openRow(app, 'insights-row-gaps');
  await range(app, '30');
  await gridDrawn(app);
  await tap(app, 'insights-gaps-day-2026-11-11');
  expect(text(app, 'insights-gaps-picked')).toMatch(/^10–12 Nov · 3 days/);

  // All time reads the account's whole history first; the pick is still that gap.
  await range(app, 'all');
  await app.until(() => /^3/.test(text(app, 'insights-gaps-hero-value') ?? ''), 'All time’s three gaps');
  await gridDrawn(app);
  // It said "3–6 Jul": the first gap's place, not the gap.
  expect(text(app, 'insights-gaps-picked')).toMatch(/^10–12 Nov · 3 days/);
  expect(picked(app)).toEqual(['2026-11-10', '2026-11-11', '2026-11-12']);

  // Another gap, not in the 30 days: the pick clears, and stays cleared on the way back.
  await tap(app, 'insights-gaps-day-2026-07-04');
  expect(text(app, 'insights-gaps-picked')).toMatch(/^3–6 Jul · 4 days/);
  await range(app, '30');
  await app.until(() => /^1/.test(text(app, 'insights-gaps-hero-value') ?? ''), 'the one gap of 30 days');
  await gridDrawn(app);
  expect(picked(app)).toEqual([]);
  expect(text(app, 'insights-gaps-picked')).toBe('27 of 30 days revised');
  await range(app, 'all');
  await app.until(() => /^3/.test(text(app, 'insights-gaps-hero-value') ?? ''), 'All time again');
  await gridDrawn(app);
  expect(picked(app)).toEqual([]);
  await app.close();
});

it('[ACT-42] in Arabic a gap’s dates are in one kind of digits, on its tiles, over the grid and for VoiceOver', async () => {
  const phone = await account('2026-11-01', daysBut('2026-11-01', TODAY, [['2026-11-18', '2026-11-21'], ['2026-11-24', '2026-11-25']]));
  const app = await openActivity(phone);
  const { i18n } = app.mods.require<typeof import('../../../src/i18n')>('src/i18n');
  await app.act(async () => {
    await i18n.changeLanguage('ar');
  });
  try {
    await openRow(app, 'insights-row-gaps');
    await app.until(() => shows(app, 'insights-gaps-tile-longest'), 'the tiles');
    await gridDrawn(app);
    await tap(app, 'insights-gaps-day-2026-11-19');
    // «18–٢١» before.
    expect(text(app, 'insights-gaps-tile-longest')).toContain('١٨–٢١ نوفمبر');
    expect(text(app, 'insights-gaps-tile-recent')).toContain('٢٤–٢٥ نوفمبر');
    expect(text(app, 'insights-gaps-picked')).toContain('١٨–٢١ نوفمبر');
    expect(app.screen.getByTestId('insights-gaps-day-2026-11-18').props.accessibilityLabel).toContain('١٨–٢١');
    for (const id of ['insights-gaps-hero', 'insights-gaps-tiles', 'insights-gaps-days']) expect(text(app, id)).not.toMatch(/[0-9]/);
  } finally {
    await app.act(async () => {
      await i18n.changeLanguage('en');
    });
  }
  await app.close();
});
