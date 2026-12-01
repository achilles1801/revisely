// The sun: Coverage's own page on the one Activity tab (BEHAVIOUR.md ACT-47; Majd, Nov 30 2026: "The sun: Chosen"; boards
// ~/Documents/revisely-today-mocks/gaps-nov30-4). The real Activity screen, the page and Last revised in Revisely Dev, against the
// emulators: late by the plan and not by days, who is named and what it says, its one action, and offline. Where every ray is:
// properties/sunView; how it is drawn and touched: QuranSun.test, SunPage.test.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { activityStack, flatText } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { getServerDoc, setServerDoc, timestamp } from '../harness/serverDocs';

const TODAY = '2026-11-28';
const ago = (n: number, from = TODAY) => {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, { includeHiddenElements: true }) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, { includeHiddenElements: true });
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};
const label = (app: OpenApp, testID: string) =>
  (app.screen.queryByTestId(testID)?.props.accessibilityLabel as string | undefined)?.replace(/ /g, ' ').replace(/‑/g, '-');
async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

function devActivity(mods: Booted) {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
  return activityStack(mods);
}

/** Pages revised on `day`: a Revised item, as the day's + writes it, and each page's own record. */
async function revisedOn(uid: string, day: string, pages: number[]): Promise<void> {
  const at = `${day}T18:00:00.000Z`;
  await setServerDoc(`users/${uid}/revisions/manual-${day}-${pages[0]}`, {
    id: `manual-${day}-${pages[0]}`, uid, day, countsFor: day, occurredAt: Date.parse(at), source: 'manual', pages, skipped: [], assigned: [], minutes: null, recordings: [],
  });
  await Promise.all(pages.map((p) => setServerDoc(`users/${uid}/pages/${p}`, { lastRevisedAt: timestamp(at) })));
}

/** An account made on `made` with `memorized`, revised as `revised` says ([days ago, pages]), in that order. */
async function account(memorized: number[], user: Record<string, unknown>, revised: [number, number[]][], made = '2026-06-01'): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${made} 12:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized, user });
  const { uid } = first;
  await first.close();
  await markPreviewTester(uid);
  for (const [n, pages] of revised) await revisedOn(uid, ago(n), pages);
  setNow(`${TODAY} 09:00`);
  return { phone, uid };
}

const navOf = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function openActivity(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(devActivity);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  await app.act(async () => navOf(app).navigate('Activity'));
  await app.until(() => shows(app, 'insights-row-coverage'), 'Coverage’s row');
  return app;
}
async function openSun(phone: Phone): Promise<OpenApp> {
  const app = await openActivity(phone);
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'sun-words'), 'the sun’s page');
  return app;
}
/** The title and the lines under it, as they are read out. */
const words = (app: OpenApp) => label(app, 'sun-words');
const says = (app: OpenApp, what: RegExp) => app.until(() => what.test(words(app) ?? ''), `the words ${what} (they are "${words(app)}")`);
const bar = (app: OpenApp) => ['section-range', 'section-range-row', 'sun-list'].filter((id) => shows(app, id));

it('[ACT-47] [ACT-30] late surahs are named with Last revised’s own days, longest first; the list button has them in the same order; Revise these first tomorrow puts their pages first', async () => {
  // Juz 27 to 30 (522–604) at 20 a day: round in 5 days. All of it revised 2 days ago but three surahs, by pages of their own.
  const hadid = pagesRange(538, 541);
  const mulk = pagesRange(562, 563);
  const muzzammil = [574];
  const all = pagesRange(522, 604);
  const late = new Set([...hadid, ...mulk, ...muzzammil]);
  const { phone, uid } = await account(all, { dailyPageCapacity: 20 }, [
    [20, hadid],
    [15, mulk],
    [10, muzzammil],
    [2, all.filter((p) => !late.has(p))],
  ]);
  const app = await openActivity(phone);
  // The row says what the page opens on, whatever the list's range, and VoiceOver hears no range.
  expect(text(app, 'insights-row-coverage-figure')).toMatch(/^3\s*surahs late$/);
  expect(label(app, 'insights-row-coverage')).toBe('Coverage, 3 surahs late');
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'sun-words'), 'the sun’s page');
  await says(app, /^3 surahs are late/);
  expect(text(app, 'sun-words-line-0')).toBe('Al-Hadid 20 days, Al-Mulk 15 days, Al-Muzzammil 10 days.');
  expect(text(app, 'sun-words-line-1')).toMatch(/^They all come round by /);
  // No range here, no juz tiles and none of Coverage's views; the list button in the range's place.
  expect(bar(app)).toEqual(['sun-list']);
  for (const id of ['juz-tile-30', 'coverage-views', 'insights-coverage-figure']) expect(shows(app, id)).toBe(false);
  // Once round and a bit, in the middle, once the items are in.
  await app.until(() => shows(app, 'quran-sun-number'), 'the number in the middle');
  expect(text(app, 'quran-sun-number')).toBe('1');
  expect(label(app, 'quran-sun')).toBe('Your Qur’an, 1 time round');
  // VoiceOver goes by what it is cut by, and starts where the sentence does.
  await tap(app, 'sun-cut-surah');
  expect(app.screen.getByTestId('quran-sun').props.accessibilityValue).toEqual({ text: 'Al-Hadid, 20 days, late, 7 of 64' });

  // The list: every surah, the longest wait first, with the days the sentence said.
  await tap(app, 'sun-list');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-row-surah-/).length > 0, 'Last revised, by surah');
  expect(app.screen.getAllByTestId(/^last-revised-row-surah-/).slice(0, 3).map((r) => r.props.testID)).toEqual([57, 67, 73].map((s) => `last-revised-row-surah-${s}`));
  expect(label(app, 'last-revised-row-surah-57')).toMatch(/20 days ago/);
  expect(label(app, 'last-revised-row-surah-67')).toMatch(/15 days ago/);
  await app.act(async () => navOf(app).goBack());
  await app.until(() => !shows(app, 'last-revised-row-surah-57'), 'back on the sun');

  // The one action: exactly those pages, for tomorrow alone, with a toast; then it says so.
  await tap(app, 'sun-first-tomorrow');
  await app.until(() => shows(app, 'sun-first-tomorrow-done'), 'First tomorrow ✓');
  expect(shows(app, 'sun-first-tomorrow')).toBe(false);
  await app.untilSynced();
  const carry = (await getServerDoc(`users/${uid}`))?.carryOver as { day: string; pages: number[]; next?: { day: string; pages: number[] } };
  const tomorrow = carry.next ?? carry;
  expect(tomorrow.day).toBe('2026-11-29');
  expect([...tomorrow.pages].sort((a, b) => a - b)).toEqual([...late].sort((a, b) => a - b));
  await app.close();
});

it('[ACT-47] late is by the plan and not by days: three days is late on a 2-day plan, and 59 is not on a 60-day one', async () => {
  // Juz 30 at 12 a day comes round in 2 days: An-Naba and what follows, three days ago.
  const juz30 = pagesRange(582, 604);
  const two = await account(juz30, { dailyPageCapacity: 12 }, [
    [3, pagesRange(582, 584)],
    [1, pagesRange(585, 604)],
  ]);
  let app = await openSun(two.phone);
  await says(app, /late/);
  expect(words(app)).toMatch(/^(An-Naba|2 surahs|3 surahs)/);
  expect(text(app, 'sun-words-line-0')).toMatch(/3 days/);
  await app.close();

  // Al-Baqarah's first 120 pages at 2 a day: round in 60 days. The oldest has waited 59.
  const pages = pagesRange(2, 121);
  const sixty = await account(
    pages,
    { dailyPageCapacity: 2 },
    Array.from({ length: 60 }, (_, i): [number, number[]] => [59 - i, [pages[2 * i], pages[2 * i + 1]]]),
  );
  app = await openSun(sixty.phone);
  await says(app, /^Nothing is late/);
  expect(text(app, 'sun-words-line-0')).toBe('Al-Baqarah has waited longest, 59 days.');
  expect(shows(app, 'sun-first-tomorrow')).toBe(false);
  await app.close();
});

it('[ACT-47] away for weeks: how long, when the plan has brought everything round, and Start with today’s pages opens today’s session', async () => {
  const { phone } = await account(pagesRange(522, 604), { dailyPageCapacity: 20 }, [[36, pagesRange(522, 604)]]);
  const app = await openActivity(phone);
  expect(label(app, 'insights-row-coverage')).toBe('Coverage, 5 weeks away');
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'sun-words'), 'the sun’s page');
  await says(app, /^36 days since you revised/);
  expect(text(app, 'sun-words-line-0')).toMatch(/^Your plan brings everything round by /);
  expect(shows(app, 'quran-sun-ghosts')).toBe(true);
  await tap(app, 'sun-start-today');
  await app.until(() => navOf(app).getCurrentRoute()?.name === 'ActiveRevision', 'today’s session');
  await app.close();
});

it('[ACT-47] back after weeks with today’s pages done: what is on time, not what is late or “0 days since you revised”, and no button for a day that is done', async () => {
  const { phone } = await account(pagesRange(522, 604), { dailyPageCapacity: 20 }, [[36, pagesRange(522, 604)]]);
  // Today's twenty, whichever they are, logged by hand.
  let app = await openActivity(phone);
  const { generateDailyAssignment } = app.mods.require<{ generateDailyAssignment: (p: unknown[], q: unknown[], u: unknown, d: Date) => { pages: number[] } }>('src/lib/algorithm');
  const todays = generateDailyAssignment(app.app.pages, [], app.app.user, new Date(2026, 10, 28)).pages;
  const { uid } = app;
  await app.close();
  expect(todays.length).toBe(20);
  await revisedOn(uid, TODAY, todays);
  app = await openSun(phone);
  await says(app, /^20 of 83 pages are on time/);
  expect(shows(app, 'sun-start-today')).toBe(false);
  await app.close();
});

it('[ACT-47] the first time round: the pages so far and when it ends, with the rest as dots; never “late”', async () => {
  // Made yesterday: Juz 30 at 5 a day, yesterday's five revised.
  const { phone } = await account(pagesRange(582, 604), { dailyPageCapacity: 5 }, [[1, pagesRange(582, 586)]], ago(1));
  const app = await openSun(phone);
  await says(app, /^5 of 23 pages so far/);
  expect(text(app, 'sun-words-line-0')).toMatch(/^Your first time round ends (on \d+ December|on \d+ November|tomorrow)\.$/);
  expect(shows(app, 'quran-sun-fresh')).toBe(true);
  await app.until(() => shows(app, 'quran-sun-number'), 'the number in the middle');
  expect(text(app, 'quran-sun-number')).toBe('22%');
  expect(label(app, 'quran-sun')).toBe('Your Qur’an, 22% of the first round');
  await app.close();
});

it('[ACT-47] memorized long ago and never revised is late, and says so without days', async () => {
  const { phone } = await account(pagesRange(522, 604), { dailyPageCapacity: 20 }, [[2, pagesRange(522, 561).concat(pagesRange(567, 604))]]);
  const app = await openSun(phone);
  // Al-Mulk and Al-Qalam (562–566): since the account's first day, 1 June.
  await says(app, /late/);
  expect(text(app, 'sun-words-line-0')).toBe('Al-Mulk and Al-Qalam were never revised.');
  await app.close();
});

it('[ACT-47] a surah a custom plan doesn’t hold: late, and the page says it isn’t in the plan instead of when it comes round', async () => {
  const held = pagesRange(582, 604);
  const custom = { days: [held.slice(0, 12), held.slice(12)], cycleStartDate: '2026-06-01', direction: 'forward' };
  const { phone } = await account(pagesRange(562, 563).concat(held), { dailyPageCapacity: 12, customPlan: custom }, [
    [9, pagesRange(562, 563)],
    [1, held],
  ]);
  const app = await openSun(phone);
  await says(app, /^Al-Mulk is late/);
  expect(text(app, 'sun-words-line-0')).toBe('Revised 9 days ago.');
  expect(text(app, 'sun-words-line-1')).toBe('It isn’t in your plan.');
  await app.close();
});

it('[ACT-47] [ACT-36] offline, from the phone’s copy: the rays and the words are there, and the number in the middle waits for the items', async () => {
  const { phone } = await account(pagesRange(582, 604), { dailyPageCapacity: 5 }, [[1, pagesRange(582, 604)]]);
  let app = await openActivity(phone);
  await app.untilSynced();
  await app.close();
  await phone.goOffline();
  app = await openActivity(phone);
  expect(label(app, 'insights-row-coverage')).toBe('Coverage, None late');
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'sun-words'), 'the sun’s page');
  await says(app, /^Nothing is late/);
  expect(app.screen.queryAllByTestId(/^quran-sun-juz-/, { includeHiddenElements: true }).length).toBe(1);
  expect(shows(app, 'insights-waiting')).toBe(false);
  await app.close();
});

it('[ACT-47] [ACT-29] on the one tab Gaps has no row, isn’t among the sections to arrange, and keeps its slot in what is stored', async () => {
  const { phone } = await account(pagesRange(582, 604), { dailyPageCapacity: 5 }, [[9, pagesRange(582, 604)], [1, pagesRange(582, 590)]]);
  const app = await openActivity(phone);
  await app.until(() => shows(app, 'insights-row-coverage-figure'), 'the rows');
  expect(shows(app, 'insights-row-consistency')).toBe(true);
  expect(shows(app, 'insights-row-gaps')).toBe(false);
  await tap(app, 'activity-edit-sections');
  await app.until(() => shows(app, 'sections-item-coverage'), 'the sections');
  expect(shows(app, 'sections-item-gaps')).toBe(false);
  const { cleanLayout } = app.mods.require<{ cleanLayout: (raw: unknown) => { insights: { order: string[] } } }>('src/lib/activitySections');
  expect(cleanLayout({ insights: { order: ['pace', 'gaps', 'coverage'] } }).insights.order.slice(0, 2)).toEqual(['pace', 'gaps']);
  await app.close();
});
