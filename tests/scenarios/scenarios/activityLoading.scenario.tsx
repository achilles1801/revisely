// Activity's figures before the items are read (BEHAVIOUR.md ACT-36): nothing is said until they are in, never a false zero.
// The redesign audit caught Consistency's page at "0 of 1 day, Nothing here yet in this range" for a moment, Nov 29 2026. It
// wants a year of items, the phone had kept 90 days from the tab, and a copy that didn't reach back a year was dropped: every
// tap drew from none until the server answered, and with no connection it never did. Here the connection is cut, so what is
// said without the server stays on screen.

import { newAccount, pagesRange } from '../harness/account';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText, Home } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';

const DAY = '2026-11-24';

function devActivity(mods: Booted) {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  return activityStack(mods);
}

const has = (app: OpenApp, id: string): boolean => app.screen.queryAllByTestId(id).length > 0;
const text = (app: OpenApp, id: string): string => {
  const node = app.screen.queryByTestId(id);
  return node ? flatText(node) : '';
};

async function tap(app: OpenApp, id: string): Promise<void> {
  await app.until(() => has(app, id), `${id} to show`);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(id));
  });
}

async function openActivity(app: OpenApp): Promise<void> {
  const nav = app.mods.require<{ navigation: { current: { navigate: (name: string) => void } | null } }>('./navRef');
  await app.act(async () => nav.navigation.current?.navigate('Activity'));
  await app.until(() => has(app, 'activity-blocks-views'), 'Activity');
}

/** An account with pages 1 to 20 memorized and today's 5 revised. */
async function revisedToday(phone: Phone): Promise<void> {
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await first.close();
  const app = await phone.open(activityStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  await session.ready();
  await session.swipeThrough();
  await session.back();
  await home.ready();
  await app.untilSynced();
  await app.close();
}

it('[ACT-36] Consistency, tapped from Activity with no connection, says what the phone kept, never 0 days', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 18:00`);
  const phone = new Phone();
  await revisedToday(phone);

  // Activity read online once, so the phone keeps its 90 days.
  const app = await phone.open(devActivity);
  await new Home(app).ready();
  await openActivity(app);
  await app.until(() => /1\s*of 1 day/.test(text(app, 'insights-row-consistency')), 'the row’s figure', 45_000);

  await phone.goOffline();
  await tap(app, 'insights-row-consistency');
  await app.until(() => has(app, 'consistency-page'), 'Consistency’s page');
  await app.idle(2000);
  expect(text(app, 'consistency-page')).not.toContain('Nothing here yet');
  expect(text(app, 'consistency-revising-hero')).toMatch(/^1\s*of 1 day/);
  // Full cycles need a year of items, which the phone hasn't: nothing is said of them.
  await tap(app, 'pill-cycles');
  expect(has(app, 'insights-waiting')).toBe(true);
  expect(has(app, 'consistency-cycles-none')).toBe(false);
  expect(text(app, 'insights-waiting')).toBe('Check your connection and try again.');
  // Back online, the year is read by itself.
  await phone.goOnline();
  await app.until(() => /^5\s*of 20 pages/.test(text(app, 'consistency-cycles-hero')), 'the cycle', 45_000);
  expect(has(app, 'insights-waiting')).toBe(false);
  await app.close();
});

it('[ACT-36] with nothing read yet and nothing kept, Activity’s rows have their names and no figures, and a section’s page is blank; both fill in once the items are read', async () => {
  setZone(ZONES.chicago);
  setNow(`${DAY} 18:00`);
  const phone = new Phone();
  await revisedToday(phone);
  for (const key of [...phone.storage.keys()]) if (key.startsWith('@revisely_activity_kept')) phone.storage.delete(key);

  await phone.goOffline();
  const app = await phone.open(devActivity);
  await new Home(app).ready();
  await openActivity(app);
  await app.until(() => has(app, 'insights-row-consistency'), 'the rows');
  await app.idle(2000);
  // "0%", "0 of 1 day" and "0 pages" were here until the server answered.
  // Coverage's says what its page's title does, from the account's pages alone: it needs no items (ACT-47).
  for (const id of ['insights-row-consistency']) expect(text(app, id)).not.toMatch(/\d/);
  await tap(app, 'insights-row-consistency');
  await app.until(() => has(app, 'activity-section'), 'Consistency’s page');
  await app.idle(2000);
  expect(has(app, 'consistency-page')).toBe(false);
  expect(has(app, 'insights-waiting')).toBe(true);

  await phone.goOnline();
  await app.until(() => /^1\s*of 1 day/.test(text(app, 'consistency-revising-hero')), 'the real figure', 45_000);
  await tap(app, 'back');
  await app.until(() => /1\s*of 1 day/.test(text(app, 'insights-row-consistency')), 'the row’s figure', 45_000);
  await app.close();
});
