// Consistency's full cycles, after the page went (Majd, Dec 7 2026: "yes ur pick"): Coverage's page says the full cycle in one line
// (ACT-71). Revisely Dev, the real screens against the emulators.

import type { ReactElement } from 'react';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { setServerDoc, timestamp } from '../harness/serverDocs';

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
