// Consistency's two useful parts, after the page went (Majd, Dec 7 2026: "what's even the difference between that and just a users
// streaks?", then "yes ur pick"): Home's streak opens its sheet with this month's days revised (HOME-18), and Coverage's page says the
// full cycle in one line (ACT-71). Revisely Dev, the real screens against the emulators.

import type { ReactElement } from 'react';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText, Home, homeStack } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { setServerDoc, timestamp } from '../harness/serverDocs';

jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));

const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, { includeHiddenElements: true }) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, { includeHiddenElements: true });
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}
/** Revisely Dev: the one Activity tab, where Consistency is gone. */
function dev(mods: Booted, stack: (m: Booted) => ReactElement): ReactElement {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  return stack(mods);
}

it('[HOME-18] the streak on Home opens its sheet: the streak, and this month’s days revised', async () => {
  setZone(ZONES.london);
  setNow('2026-11-02 08:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const { uid } = first;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  // Monday's five pages, revised on Monday (by hand, as the day's + does): Monday is done, a 1-day streak.
  setNow('2026-11-02 20:00');
  const app = await phone.open((m) => dev(m, homeStack));
  await new Home(app).ready();
  const { queueChange } = app.mods.require<typeof import('../../../src/lib/offline/queue')>('src/lib/offline/queue');
  const { manualRevisionItem } = app.mods.require<typeof import('../../../src/lib/manualRevision')>('src/lib/manualRevision');
  await app.act(async () => {
    await queueChange({ kind: 'revision.add', item: manualRevisionItem({ uid, day: '2026-11-02', now: Date.now(), pages: pagesRange(1, 5), minutes: null }) });
  });
  await app.untilSynced();
  await app.until(() => /1-day streak/.test(text(app, 'today-ring-header') ?? ''), 'the 1-day streak');

  await tap(app, 'row-meta-tap');
  await app.until(() => shows(app, 'streak-sheet'), 'the streak’s sheet');
  expect(text(app, 'streak-sheet-days')).toBe('1-day streak');
  // The 1st and the 2nd so far, revised on the 2nd.
  expect(text(app, 'streak-sheet-month')).toBe('1 of 2 days revised this month');
  await app.close();
});

it('[ACT-71] Coverage’s page says the full cycle under way in one line, against the plan’s days', async () => {
  const TODAY = '2026-11-28';
  const ago = (n: number) => {
    const d = new Date(`${TODAY}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  setZone(ZONES.chicago);
  setNow('2026-10-01 12:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(1, 10), user: { dailyPageCapacity: 5 } });
  const { uid } = first;
  await first.close();
  await markPreviewTester(uid);
  // A whole cycle 20 and 19 days ago (pages 1–5, then 6–10); then 1–2 and 3–4 in the last two days: the next is under way.
  for (const [n, pages] of [[20, [1, 2, 3, 4, 5]], [19, [6, 7, 8, 9, 10]], [2, [1, 2]], [1, [3, 4]]] as [number, number[]][]) {
    const day = ago(n);
    const at = `${day}T18:00:00.000Z`;
    await setServerDoc(`users/${uid}/revisions/manual-${day}-${pages[0]}`, {
      id: `manual-${day}-${pages[0]}`, uid, day, countsFor: day, occurredAt: Date.parse(at), source: 'manual', pages, skipped: [], assigned: [], minutes: null, recordings: [],
    });
    await Promise.all(pages.map((p) => setServerDoc(`users/${uid}/pages/${p}`, { lastRevisedAt: timestamp(at) })));
  }
  setNow(`${TODAY} 09:00`);
  const app = await phone.open((m) => dev(m, activityStack));
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  await app.act(async () => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current.navigate('Activity'));
  // No Consistency row on the one tab.
  await app.until(() => shows(app, 'insights-row-coverage'), 'Coverage’s row');
  expect(shows(app, 'insights-row-consistency')).toBe(false);
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'shelf-cycle'), 'the cycle’s line');
  // The cycle began the day after the last ended (18 days ago): 19 days, today included, past the plan's.
  expect(text(app, 'shelf-cycle')).toMatch(/^This cycle: 4 of 10 pages · \d+ days past \d+$/);
  await app.close();
});
