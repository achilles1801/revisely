// The memorizing streak and a break from it (BEHAVIOUR.md MEM-18, Revisely Dev; Majd, Nov 30 2026, chose "Only a marked day adds. A
// worked-on day keeps it."), and changes still waiting in the timeline (MEM-14): the real Home, page, outbox and rules. From 1.0.5 Home's
// memorizing card says today's goal alone, never the streak (HOME-16): Memorization's page says it, in Revisely Dev's Original version
// (MEM-20); the store app's page, Surah as hero, has none.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc, setServerDoc } from '../harness/serverDocs';
import { Home, flatText } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/memorizedInSettings', () => ({ ...jest.requireActual('../../../src/lib/release/memorizedInSettings'), memorizedInSettingsEnabled: () => true }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));

// 5 pages a day over pages 1-20 from Monday 2 November 2026.
const MONDAY = '2026-11-02';

/** Home with the real Activity, a section's page, a day and Memorized pages behind it, as Revisely Dev. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  // The timeline and its streak are Memorization's Original page (MEM-14, MEM-18): Revisely Dev's, picked in Settings › Testing
  // (MEM-20). The store app's Surah as hero has neither. Home's card as Revisely Dev has it, Gold thread (HOME-17).
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  req<typeof import('../../../src/lib/release/memorizationPage')>('src/lib/release/memorizationPage').setMemorizationPageForTests('current');
  req<typeof import('../../../src/lib/release/homeMemorizingCard')>('src/lib/release/homeMemorizingCard').setHomeCardForTests('thread');
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  return h(
    ReadingTimerProvider,
    null,
    h(
      NavigationContainer,
      { ref: (r: unknown) => (nav.navigation.current = r) },
      h(
        Stack.Navigator,
        { screenOptions: { headerShown: false, animation: 'none' } },
        h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default }),
        h(Stack.Screen, { name: 'Activity', component: req<any>('src/screens/activity/ActivityScreen').default }),
        h(Stack.Screen, { name: 'ActivitySection', component: req<any>('src/screens/activity/ActivitySectionScreen').default }),
        h(Stack.Screen, { name: 'ActivityDay', component: req<any>('src/screens/activity/ActivityDayScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'ActivityMonth', 'Insights', 'QuranReader', 'LastRevised', 'PagesByStrength', 'SurahSets'].map((name) =>
          h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const HIDDEN = { includeHiddenElements: true } as const;
const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, HIDDEN) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, HIDDEN);
  return el ? plain(flatText(el)) : null;
};
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID)));
  await app.idle(50);
}
async function press(app: OpenApp, label: string): Promise<void> {
  await app.until(() => app.screen.queryByText(label) != null, label);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByText(label)));
  await app.idle(50);
}
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
const openPage = async (app: OpenApp) => {
  await app.act(async () => nav(app).navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'memorizing-timeline'), 'the timeline');
};
const back = async (app: OpenApp) => {
  await app.act(async () => nav(app).goBack());
  await app.idle(50);
};
const queue = async (app: OpenApp, change: object) => {
  const { queueChange } = app.mods.require<typeof import('../../../src/lib/offline/queue')>('src/lib/offline/queue');
  await app.act(async () => void (await queueChange(change as never)));
  await app.idle(50);
};
const mark = (app: OpenApp, page: number, day: string) => queue(app, { kind: 'memorization.mark', day, pages: [page], at: Date.now() });
/** Home's memorizing card: today's goal in words (HOME-16). */
const status = (app: OpenApp) => text(app, 'today-active-goal');
/** Its button's words (a link's chevron after them). */
const button = (app: OpenApp) => {
  const said = text(app, 'today-active-continue') ?? '';
  return ['Memorize', 'Pick up', 'I’m back', 'Continue'].find((w) => said.startsWith(w)) ?? said;
};
/**
 * What used to be one line on Home, "today · the streak": today's words on Home's card (nothing done yet, "Today's goal: …"), and the
 * streak on Memorization's page, opened and left again.
 */
async function says(app: OpenApp, words: string): Promise<void> {
  const [today, streak] = words.split(' · ');
  const card = /^\d+ pages? today$/.test(today) ? `Today’s goal: ${today.replace(/ today$/, '')}` : today;
  await app.until(() => status(app) === card, card);
  if (!streak) return;
  await openPage(app);
  await app.until(() => (text(app, 'memorizing-streak') ?? '').includes(streak), `the page: ${streak}`);
  await back(app);
  // Never on Home.
  expect(status(app)).toBe(card);
  expect(app.screen.queryByText(/days in a row|waiting for today|days kept/)).toBeNull();
}
const label = (app: OpenApp, day: string) => app.screen.queryByTestId(`memorizing-day-${day}`)?.props.accessibilityLabel as string | undefined;
const kept = async (uid: string) => (await getServerDoc(`users/${uid}`))?.memorizing as Record<string, unknown>;

const GOAL = { goal: { kind: 'pages', n: 2 }, rest: [], hidden: false, pausedOn: null, past: [] };
const item = (uid: string, day: string, page: number) =>
  setServerDoc(`users/${uid}/memorizations/${day}`, { id: day, uid, day, occurredAt: 1, source: 'manual', pages: [page], minutes: null, updatedAt: 1, recordings: [] });
const session = (uid: string, day: string) =>
  setServerDoc(`users/${uid}/memorizing/s-${day}`, { v: 1, day, startedAt: 1, endedAt: 2, timedSecs: 0, heldSecs: 300, pages: [21], ayahs: [], recordings: [], takes: [], listened: null, updatedAt: 1 });

/** Marked 28, 29 and 31 October, worked on the 30th, nothing on 1 November: three days, waiting for today. */
async function account(fields: Record<string, any> = { memorizing: GOAL }): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`users/${uid}`, fields);
  await item(uid, '2026-10-28', 1);
  await item(uid, '2026-10-29', 2);
  await session(uid, '2026-10-30');
  await item(uid, '2026-10-31', 3);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  return { phone, uid };
}
async function open(phone: Phone, at = `${MONDAY} 09:00`): Promise<OpenApp> {
  setNow(at);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await app.until(() => has(app, 'today-active-surah'), 'memorizing on Home');
  return app;
}

it('[MEM-18] only a marked day adds, a worked-on day keeps it, one empty day waits: on Memorization’s page, at once and through a restart', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await says(app, '2 pages today · 3 days, waiting for today');
  await openPage(app);
  expect(text(app, 'memorizing-streak')).toContain('3 days, waiting for today');
  expect(text(app, 'memorizing-streak')).toContain('Longest: 3 days');
  expect(label(app, '2026-10-30')).toBe('30 October, worked on');
  await back(app);

  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  sync.holdSync(uid);
  await mark(app, 21, MONDAY);
  await says(app, '50% of today’s goal · 4 days in a row');
  // An old day's entry taken away, not sent either: what it was worked out from has changed, and so has it.
  await queue(app, { kind: 'memorization.delete', day: '2026-10-31', id: '2026-10-31' });
  await says(app, '50% of today’s goal');
  await app.close();

  // From what the phone kept, with what is still waiting.
  const again = await open(phone);
  expect(status(again)).toBe('50% of today’s goal');
  await again.untilSynced();
  expect(await getServerDoc(`users/${uid}/memorizations/2026-10-31`)).toBeNull();
  expect(status(again)).toBe('50% of today’s goal');
  await again.close();
});

it('[MEM-18] without a goal there is none of it, and the revision’s streak never counts it', async () => {
  const { phone } = await account({ memorizing: null });
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  await app.act(async () => nav(app).navigate('ActivitySection', { section: 'memorization' }));
  await app.until(() => has(app, 'memorizing-timeline'), 'the timeline');
  expect(has(app, 'memorizing-streak')).toBe(false);
  expect(has(app, 'memorizing-menu')).toBe(false);
  await back(app);
  expect(app.screen.queryByText(/days in a row|waiting for today/)).toBeNull();
  await app.close();
});

it('[MEM-18] Take a break keeps it for as long as it lasts; I’m back goes on from it', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await openPage(app);
  await tap(app, 'memorizing-menu');
  await press(app, 'Take a break');
  await app.until(() => (text(app, 'memorizing-streak') ?? '').includes('On a break · 3 days kept'), 'the page says it');
  await back(app);
  await says(app, 'On a break · 3 days kept');
  expect(button(app)).toBe('I’m back');
  await app.untilSynced();
  expect(await kept(uid)).toEqual({ ...GOAL, pausedOn: MONDAY, past: [{ to: '2026-11-01', rest: [], paused: false }] });
  await app.close();

  // Three weeks on it is as it was. "I'm back" ends it there, and the three weeks stay a break.
  const later = await open(phone, '2026-11-23 09:00');
  await says(later, 'On a break · 3 days kept');
  await tap(later, 'today-active-continue');
  await later.until(() => status(later) !== 'On a break', 'back');
  await later.untilSynced();
  expect(await kept(uid)).toEqual({ ...GOAL, pausedOn: null, past: [{ to: '2026-11-01', rest: [], paused: false }, { to: '2026-11-22', rest: [], paused: true }] });
  await mark(later, 21, '2026-11-23');
  await says(later, '50% of today’s goal · 4 days in a row');
  await later.untilSynced();
  await later.close();
});

it('[MEM-18] anything marked ends a break from that day, and nothing is written for it; taken back, they are on it again', async () => {
  const onBreak = { ...GOAL, pausedOn: '2026-11-01', past: [{ to: '2026-10-31', rest: [], paused: false }] };
  const { phone, uid } = await account({ memorizing: onBreak });
  const app = await open(phone, '2026-11-20 09:00');
  await says(app, 'On a break · 3 days kept');
  await mark(app, 21, '2026-11-20');
  await says(app, '50% of today’s goal · 4 days in a row');
  expect(button(app)).toBe('Memorize');
  await app.untilSynced();
  expect(await kept(uid)).toEqual(onBreak);
  await queue(app, { kind: 'memorization.delete', day: '2026-11-20', id: '2026-11-20' });
  await says(app, 'On a break · 3 days kept');
  await mark(app, 21, '2026-11-20');
  await says(app, '50% of today’s goal · 4 days in a row');
  await app.untilSynced();
  await app.close();

  // Two days later it waits, as for anyone; and a break taken then begins there, the first one over where the mark was.
  const later = await open(phone, '2026-11-22 09:00');
  await says(later, '2 pages today · 4 days, waiting for today');
  await openPage(later);
  await tap(later, 'memorizing-menu');
  await press(later, 'Take a break');
  await later.until(() => (text(later, 'memorizing-streak') ?? '').includes('On a break · 4 days kept'), 'the page says it');
  await later.untilSynced();
  expect(await kept(uid)).toEqual({
    ...GOAL,
    pausedOn: '2026-11-22',
    past: [{ to: '2026-10-31', rest: [], paused: false }, { to: '2026-11-19', rest: [], paused: true }, { to: '2026-11-21', rest: [], paused: false }],
  });
  await later.close();
});

it('[MEM-14] a mark, a delete and an edit still waiting on the phone are in the timeline at once', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  const sync = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  await openPage(app);
  sync.holdSync(uid);
  expect(label(app, MONDAY)).toBeUndefined();
  await mark(app, 21, MONDAY);
  await app.until(() => /^2 November, .+ memorized$/.test(label(app, MONDAY) ?? ''), 'today marked');
  expect(has(app, 'memorizing-last')).toBe(false);
  await queue(app, { kind: 'memorization.delete', day: MONDAY, id: MONDAY });
  await app.until(() => label(app, MONDAY) === undefined && has(app, 'memorizing-last'), 'today taken back');
  // An edit that leaves an entry with nothing (MEM-15).
  await queue(app, { kind: 'memorization.unmark', day: '2026-10-28', pages: [1], verses: [] });
  await app.until(() => label(app, '2026-10-28') === undefined, 'that day is gone');
  expect(label(app, '2026-10-29')).toMatch(/^29 October, .+ memorized$/);
  sync.releaseSync(uid);
  await app.untilSynced();
  await app.until(() => label(app, '2026-10-28') === undefined && /^29 October, .+ memorized$/.test(label(app, '2026-10-29') ?? ''), 'and once it is sent');
  await app.close();
});

it('[MEM-18] a streak longer than the year that is read goes on into the days before it, and through a restart and the next day', async () => {
  const { phone, uid } = await account();
  // 430 days, to yesterday: the year read is 400.
  const day = (n: number) => new Date(Date.UTC(2026, 10, 1 - n)).toISOString().slice(0, 10);
  for (let n = 0; n < 430; n += 43) await Promise.all(Array.from({ length: 43 }, (_, i) => item(uid, day(n + i), 1 + ((n + i) % 20))));
  const app = await open(phone);
  await says(app, '2 pages today · 430 days in a row');
  await openPage(app);
  await app.until(() => (text(app, 'memorizing-streak') ?? '').includes('Longest: 430 days'), 'the longest');
  await back(app);
  await mark(app, 21, MONDAY);
  await says(app, '50% of today’s goal · 431 days in a row');
  await app.untilSynced();
  await app.close();
  // From what the phone kept, before anything is read.
  const again = await open(phone);
  await says(again, '50% of today’s goal · 431 days in a row');
  await again.close();
  // The year moves on a day: what fell off it is still counted.
  const next = await open(phone, '2026-11-03 09:00');
  await says(next, '2 pages today · 431 days in a row');
  // An entry of long ago taken away: two days with nothing there end it where they are.
  await queue(next, { kind: 'memorization.delete', day: day(425), id: day(425) });
  await queue(next, { kind: 'memorization.delete', day: day(424), id: day(424) });
  await says(next, '2 pages today · 425 days in a row');
  await next.untilSynced();
  await next.close();
});

it('[MEM-18] a break taken with something already marked today holds, through a restart; something more marked ends it', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await mark(app, 21, MONDAY);
  await says(app, '50% of today’s goal · 4 days in a row');
  await openPage(app);
  await tap(app, 'memorizing-menu');
  await press(app, 'Take a break');
  await app.until(() => (text(app, 'memorizing-streak') ?? '').includes('On a break · 4 days kept'), 'the page says it');
  await back(app);
  await says(app, 'On a break · 4 days kept');
  await app.untilSynced();
  expect(await kept(uid)).toEqual({ ...GOAL, pausedOn: '2026-11-03' });
  await app.close();
  const again = await open(phone);
  await says(again, 'On a break · 4 days kept');
  expect(button(again)).toBe('I’m back');
  await again.close();
  // The next day, and three weeks on, it is what any break is.
  const later = await open(phone, '2026-11-23 09:00');
  await says(later, 'On a break · 4 days kept');
  await later.close();

  const { phone: other, uid: theirs } = await account();
  const same = await open(other);
  await mark(same, 21, MONDAY);
  await openPage(same);
  await tap(same, 'memorizing-menu');
  await press(same, 'Take a break');
  await same.until(() => (text(same, 'memorizing-streak') ?? '').includes('On a break'), 'on a break');
  await back(same);
  await mark(same, 22, MONDAY);
  await says(same, '2 pages today, done · 4 days in a row');
  await same.untilSynced();
  expect(await kept(theirs)).toEqual(GOAL);
  await same.close();
});

it('[MEM-18] a break taken on a marked day: “I’m back” the same day leaves nothing of it; the mark taken back, it begins that day', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  const pause = async () => {
    await openPage(app);
    await tap(app, 'memorizing-menu');
    await press(app, 'Take a break');
    await app.until(() => (text(app, 'memorizing-streak') ?? '').includes('On a break'), 'on a break');
    await back(app);
  };
  await mark(app, 21, MONDAY);
  await pause();
  await tap(app, 'today-active-continue');
  await says(app, '50% of today’s goal · 4 days in a row');
  await app.untilSynced();
  expect(await kept(uid)).toEqual(GOAL);
  await pause();
  await queue(app, { kind: 'memorization.delete', day: MONDAY, id: MONDAY });
  await says(app, 'On a break · 3 days kept');
  await app.untilSynced();
  expect(await kept(uid)).toEqual({ ...GOAL, pausedOn: MONDAY, past: [{ to: '2026-11-01', rest: [], paused: false }] });
  await app.close();
});

it('[MEM-18] something marked on another phone while Home is open: Memorization’s page says its own streak, and Home’s card today’s words once it is back', async () => {
  const { phone, uid } = await account();
  const app = await open(phone);
  await says(app, '2 pages today · 3 days, waiting for today');
  // Home has today without it; the page reads it as it opens. (They kept undoing each other's longest, and the app stopped: Nov 30 2026.)
  await item(uid, MONDAY, 21);
  await openPage(app);
  await app.until(() => (text(app, 'memorizing-streak') ?? '').includes('4 days in a row'), 'the page has it');
  expect(text(app, 'memorizing-streak')).toContain('Longest: 4 days');
  await back(app);
  await says(app, '50% of today’s goal · 4 days in a row');
  await app.close();
});

it('[MEM-14] older than the year kept: the same tap reads it, a part at a time, and it ends on the first thing logged', async () => {
  const { phone, uid } = await account();
  await item(uid, '2025-03-20', 10);
  await item(uid, '2025-03-21', 11);
  await session(uid, '2025-03-19');
  const app = await open(phone);
  await openPage(app);
  expect(has(app, 'memorizing-start')).toBe(false);
  await app.until(() => app.screen.queryByText('Show March 2025') != null, 'what is before the year');
  expect(label(app, '2025-03-20')).toBeUndefined();
  await tap(app, 'memorizing-show-earlier');
  await app.until(() => /^20 March, .+ memorized$/.test(label(app, '2025-03-20') ?? ''), 'March 2025');
  expect(label(app, '2025-03-19')).toBe('19 March, worked on');
  expect(app.screen.queryByText('March 2025')).not.toBeNull();
  await app.until(() => has(app, 'memorizing-start'), 'its beginning');
  expect(has(app, 'memorizing-show-earlier')).toBe(false);
  await app.close();
});
