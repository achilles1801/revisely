// The shelf: Coverage's own page on the one Activity tab (BEHAVIOUR.md ACT-60, ACT-61; Majd, Dec 1 2026: "A: your juz as books on a
// shelf: Chosen"; ~/Documents/revisely-today-mocks/meaning-dec1). The real Activity screen, the page and Last revised in Revisely Dev,
// against the emulators: late by the plan and not by days, who is named and what it says, what is picked and found, its one action, and
// offline. Where every book stands: properties/shelf; how it is drawn and touched: ShelfPage.test.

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
async function openShelf(phone: Phone): Promise<OpenApp> {
  const app = await openActivity(phone);
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'shelf-words'), 'the shelf');
  return app;
}
/** The title and the lines under it, as they are read out. */
const words = (app: OpenApp) => label(app, 'shelf-words');
const says = (app: OpenApp, what: RegExp) => app.until(() => what.test(words(app) ?? ''), `the words ${what} (they are "${words(app)}")`);
const bar = (app: OpenApp) => ['section-range', 'section-range-row', 'shelf-list', 'shelf-find'].filter((id) => shows(app, id));

const bookLabel = (app: OpenApp, juz: number) => label(app, `shelf-book-${juz}`);
const books = (app: OpenApp) => app.screen.queryAllByTestId(/^shelf-book-/, { includeHiddenElements: true }).map((b) => Number(String(b.props.testID).slice(11)));

it('[ACT-60] [ACT-30] late juz are said with Last revised’s own days, the longest first; the list button has them in the same order; Revise these first tomorrow puts their pages first', async () => {
  // Juz 27 to 30 (522–604) at 20 a day: round in 5 days. All of it revised 2 days ago but three surahs, in three juz.
  const hadid = pagesRange(538, 541);
  const mulk = pagesRange(562, 563);
  const naba = [582];
  const all = pagesRange(522, 604);
  const late = new Set([...hadid, ...mulk, ...naba]);
  const { phone, uid } = await account(all, { dailyPageCapacity: 20 }, [
    [20, hadid],
    [15, mulk],
    [10, naba],
    [2, all.filter((p) => !late.has(p))],
  ]);
  const app = await openActivity(phone);
  // The row says what the page opens on, whatever the list's range, and VoiceOver hears no range.
  expect(text(app, 'insights-row-coverage-figure')).toMatch(/^3\s*juz late$/);
  expect(label(app, 'insights-row-coverage')).toBe('Coverage, 3 juz late');
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'shelf-words'), 'the shelf');
  await says(app, /^3 juz are late\. Juz 27 has waited longest, 20 days\.$/);
  // A book for each juz they have, and no other; each says its days.
  expect(books(app)).toEqual([27, 28, 29, 30]);
  expect([27, 28, 29, 30].map((j) => bookLabel(app, j))).toEqual(['Juz 27, revised 20 days ago, late', 'Juz 28, revised 2 days ago', 'Juz 29, revised 15 days ago, late', 'Juz 30, revised 10 days ago, late']);
  expect(text(app, 'shelf-days-27')).toBe('20 days');
  // No range here, no juz tiles and none of Coverage's views; the list and the magnifier in the range's place.
  expect(bar(app)).toEqual(['shelf-list', 'shelf-find']);
  for (const id of ['juz-tile-30', 'coverage-views', 'insights-coverage-figure', 'quran-sun']) expect(shows(app, id)).toBe(false);

  // The list: every juz, the longest wait first, with the days the books say.
  await tap(app, 'shelf-list');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-row-juz-/).length > 0, 'Last revised, by juz');
  expect(app.screen.getAllByTestId(/^last-revised-row-juz-/).map((r) => r.props.testID)).toEqual([27, 29, 30, 28].map((j) => `last-revised-row-juz-${j}`));
  expect(label(app, 'last-revised-row-juz-27')).toMatch(/20 days ago/);
  expect(label(app, 'last-revised-row-juz-30')).toMatch(/10 days ago/);
  await app.act(async () => navOf(app).goBack());
  await app.until(() => !shows(app, 'last-revised-row-juz-27'), 'back on the shelf');

  // The one action: exactly those pages, for tomorrow alone, with a toast; then it says so.
  await tap(app, 'shelf-first-tomorrow');
  await app.until(() => shows(app, 'shelf-first-tomorrow-done'), 'First tomorrow ✓');
  expect(shows(app, 'shelf-first-tomorrow')).toBe(false);
  await app.untilSynced();
  const carry = (await getServerDoc(`users/${uid}`))?.carryOver as { day: string; pages: number[]; next?: { day: string; pages: number[] } };
  const tomorrow = carry.next ?? carry;
  expect(tomorrow.day).toBe('2026-11-29');
  expect([...tomorrow.pages].sort((a, b) => a - b)).toEqual([...late].sort((a, b) => a - b));
  await app.close();
});

it('[ACT-60] [ACT-61] a book picked says its days and when it comes round, and its surahs theirs; the magnifier goes to any of them; nothing picked is written or kept', async () => {
  // Juz 29 and the first half of Juz 30 at 20 a day: round in 2 days.
  const { phone } = await account(pagesRange(562, 592), { dailyPageCapacity: 20 }, [
    [1, pagesRange(562, 581)],
    [5, pagesRange(582, 583)],
    [1, pagesRange(584, 592)],
  ]);
  const app = await openShelf(phone);
  await says(app, /^Juz 30 is late\. It has waited 5 days\. It comes round/);
  await tap(app, 'shelf-book-30');
  await says(app, /^Juz 30 was revised 5 days ago\. 2 of its 11 pages are late\. It comes round .*\. You have 11 of its 23 pages\.$/);
  expect(shows(app, 'shelf-first-tomorrow')).toBe(false);
  expect(label(app, 'shelf-surah-78')).toBe('An-Naba, revised 5 days ago, late');
  expect(label(app, 'shelf-surah-79')).toBe("An-Nazi'at, revised 5 days ago, late");
  expect(label(app, 'shelf-surah-80')).toMatch(/Abasa, revised yesterday$/);
  await tap(app, 'shelf-surah-80');
  await says(app, /Abasa was revised yesterday/);
  // The same surah again is its juz, the same juz again how they all stand.
  await tap(app, 'shelf-surah-80');
  await says(app, /^Juz 30 was revised 5 days ago/);
  await tap(app, 'shelf-book-30');
  await says(app, /^Juz 30 is late/);

  // Typing finds one in either juz; a tap picks it. What they don't have isn't there to be found.
  await tap(app, 'shelf-find');
  await app.until(() => shows(app, 'find-sheet'), 'the magnifier’s sheet');
  expect(app.screen.getByTestId('find-juz-29').props.accessibilityState).toEqual({ disabled: false });
  expect(app.screen.getByTestId('find-juz-1').props.accessibilityState).toEqual({ disabled: true });
  await app.act(async () => void app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('find-input'), 'yusuf'));
  await app.until(() => shows(app, 'find-none'), 'nothing by that name');
  await app.act(async () => void app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('find-input'), 'mulk'));
  await tap(app, 'find-surah-row-67');
  await says(app, /^Al-Mulk was revised yesterday/);
  expect(app.screen.getByTestId('shelf-surah-67').props.accessibilityState).toEqual({ selected: true });
  await app.close();
});

it('[ACT-60] late is by the plan and not by days: three days is late on a 2-day plan, and 59 is not on a 60-day one', async () => {
  // Juz 30 at 12 a day comes round in 2 days: An-Naba and what follows, three days ago.
  const juz30 = pagesRange(582, 604);
  const two = await account(juz30, { dailyPageCapacity: 12 }, [
    [3, pagesRange(582, 584)],
    [1, pagesRange(585, 604)],
  ]);
  let app = await openShelf(two.phone);
  await says(app, /^Juz 30 is late/);
  expect(text(app, 'shelf-words-line-0')).toBe('It has waited 3 days.');
  await app.close();

  // Al-Baqarah's first 120 pages at 2 a day: round in 60 days. The oldest has waited 59.
  const pages = pagesRange(2, 121);
  const sixty = await account(
    pages,
    { dailyPageCapacity: 2 },
    Array.from({ length: 60 }, (_, i): [number, number[]] => [59 - i, [pages[2 * i], pages[2 * i + 1]]]),
  );
  app = await openShelf(sixty.phone);
  await says(app, /^Nothing is late/);
  expect(text(app, 'shelf-words-line-0')).toBe('Juz 1 has waited longest, 59 days.');
  expect(shows(app, 'shelf-first-tomorrow')).toBe(false);
  await app.close();
});

it('[ACT-60] away for weeks: all of them late, and Start with today’s pages opens today’s session; with today’s done, no button for a day that is done', async () => {
  const { phone } = await account(pagesRange(522, 604), { dailyPageCapacity: 20 }, [[36, pagesRange(522, 604)]]);
  let app = await openActivity(phone);
  expect(label(app, 'insights-row-coverage')).toBe('Coverage, 4 juz late');
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'shelf-words'), 'the shelf');
  await says(app, /^4 juz are late\. Juz 27 has waited longest, 36 days\.$/);
  await tap(app, 'shelf-start-today');
  await app.until(() => navOf(app).getCurrentRoute()?.name === 'ActiveRevision', 'today’s session');
  // Today's twenty, whichever they are, logged by hand.
  const { generateDailyAssignment } = app.mods.require<{ generateDailyAssignment: (p: unknown[], q: unknown[], u: unknown, d: Date) => { pages: number[] } }>('src/lib/algorithm');
  const todays = generateDailyAssignment(app.app.pages, [], app.app.user, new Date(2026, 10, 28)).pages;
  const { uid } = app;
  await app.close();
  expect(todays.length).toBe(20);
  await revisedOn(uid, TODAY, todays);
  app = await openShelf(phone);
  await says(app, /juz are late/);
  expect(shows(app, 'shelf-start-today')).toBe(false);
  await app.close();
});

it('[ACT-60] the first time round: the pages so far and when it ends, with a plain book that says not yet; never “late”', async () => {
  // Made yesterday: Juz 30 at 5 a day, yesterday's five revised.
  const { phone } = await account(pagesRange(582, 604), { dailyPageCapacity: 5 }, [[1, pagesRange(582, 586)]], ago(1));
  const app = await openShelf(phone);
  await says(app, /^5 of 23 pages so far/);
  expect(text(app, 'shelf-words-line-0')).toMatch(/^Your first time round ends (on \w+ \d+ (November|December)|tomorrow)\.$/);
  await tap(app, 'shelf-book-30');
  expect(words(app)).not.toMatch(/late/);
  await app.close();
});

it('[ACT-60] memorized long ago and never revised is late, and says so without days', async () => {
  const { phone } = await account(pagesRange(522, 604), { dailyPageCapacity: 20 }, [[2, pagesRange(522, 561).concat(pagesRange(582, 604))]]);
  const app = await openShelf(phone);
  // Juz 29 (562–581): since the account's first day, 1 June.
  await says(app, /^Juz 29 is late\. Juz 29 was never revised\./);
  expect(text(app, 'shelf-days-29')).toBe('never');
  await app.close();
});

it('[ACT-60] a juz a custom plan doesn’t hold: late, and the page says it isn’t in the plan instead of when it comes round', async () => {
  const held = pagesRange(582, 604);
  const custom = { days: [held.slice(0, 12), held.slice(12)], cycleStartDate: '2026-06-01', direction: 'forward' };
  const { phone } = await account(pagesRange(562, 563).concat(held), { dailyPageCapacity: 12, customPlan: custom }, [
    [9, pagesRange(562, 563)],
    [1, held],
  ]);
  const app = await openShelf(phone);
  await says(app, /^Juz 29 is late\. It has waited 9 days\. It isn’t in your plan\.$/);
  await app.close();
});

it('[ACT-60] [ACT-36] offline, from the phone’s copy: the books and the words are there', async () => {
  const { phone } = await account(pagesRange(582, 604), { dailyPageCapacity: 5 }, [[1, pagesRange(582, 604)]]);
  let app = await openActivity(phone);
  await app.untilSynced();
  await app.close();
  await phone.goOffline();
  app = await openActivity(phone);
  expect(label(app, 'insights-row-coverage')).toBe('Coverage, None late');
  await tap(app, 'insights-row-coverage');
  await app.until(() => shows(app, 'shelf-words'), 'the shelf');
  await says(app, /^Juz 30 was revised yesterday/);
  expect(books(app)).toEqual([30]);
  expect(shows(app, 'insights-waiting')).toBe(false);
  await app.close();
});

it('[ACT-62] as of an earlier day: each book by what had been revised by then, nothing late and no action; today again is today', async () => {
  // Juz 29 and 30 at 20 a day, round in 3 days: both once in October, once this month, and Juz 30 again yesterday.
  const { phone } = await account(pagesRange(562, 604), { dailyPageCapacity: 20 }, [
    [39, pagesRange(562, 581)],
    [31, pagesRange(582, 604)],
    [9, pagesRange(562, 581)],
    [1, pagesRange(582, 604)],
  ]);
  const app = await openShelf(phone);
  await says(app, /^Juz 29 is late\. It has waited 9 days\./);
  // Once what was revised is in.
  await app.until(() => shows(app, 'shelf-as-of'), 'As of today');
  expect(label(app, 'shelf-as-of')).toBe('As of today');
  expect(shows(app, 'shelf-first-tomorrow')).toBe(true);
  await tap(app, 'shelf-as-of');
  await tap(app, 'sheet-action-2026-11-01');
  await says(app, /^Juz 29 had waited longest, 12 days$/);
  expect([29, 30].map((j) => bookLabel(app, j))).toEqual(['Juz 29 had waited 12 days', 'Juz 30 had waited 4 days']);
  expect(text(app, 'shelf-days-29')).toBe('12 days');
  expect(shows(app, 'shelf-first-tomorrow')).toBe(false);
  await tap(app, 'shelf-book-30');
  await says(app, /^Juz 30 had waited 4 days$/);
  await tap(app, 'shelf-book-30');
  // A week ago: Juz 29 two days before, Juz 30 not since October.
  await tap(app, 'shelf-as-of');
  await tap(app, 'sheet-action-2026-11-21');
  await says(app, /^Juz 30 had waited longest, 24 days$/);
  await tap(app, 'shelf-as-of');
  await tap(app, 'sheet-action-today');
  await says(app, /^Juz 29 is late/);
  await app.close();
});

it('[ACT-62] where what was revised isn’t all there is of it, no earlier day is offered, and today says what it did', async () => {
  const { phone, uid } = await account(pagesRange(582, 604), { dailyPageCapacity: 12 }, [[20, pagesRange(582, 604)], [1, pagesRange(582, 604)]]);
  let app = await openShelf(phone);
  await app.until(() => shows(app, 'shelf-as-of'), 'As of today');
  await app.close();
  // A page revised on a day nothing that is kept says: its own record alone.
  await setServerDoc(`users/${uid}/pages/583`, { lastRevisedAt: timestamp(`${ago(6)}T18:00:00.000Z`) });
  app = await openShelf(phone);
  await says(app, /^Juz 30 is late\. It has waited 6 days\./);
  await app.until(() => !shows(app, 'shelf-as-of'), 'no earlier day');
  await app.close();
});

it('[ACT-60] [ACT-29] on the one tab Gaps has no row, isn’t among the sections to arrange, and keeps its slot in what is stored', async () => {
  const { phone } = await account(pagesRange(582, 604), { dailyPageCapacity: 5 }, [[9, pagesRange(582, 604)], [1, pagesRange(582, 590)]]);
  const app = await openActivity(phone);
  await app.until(() => shows(app, 'insights-row-coverage-figure'), 'the rows');
  // No Consistency on the one tab (HOME-18, ACT-71).
  expect(shows(app, 'insights-row-consistency')).toBe(false);
  expect(shows(app, 'insights-row-gaps')).toBe(false);
  await tap(app, 'activity-edit-sections');
  await app.until(() => shows(app, 'sections-item-coverage'), 'the sections');
  expect(shows(app, 'sections-item-gaps')).toBe(false);
  const { cleanLayout } = app.mods.require<{ cleanLayout: (raw: unknown) => { insights: { order: string[] } } }>('src/lib/activitySections');
  expect(cleanLayout({ insights: { order: ['pace', 'gaps', 'coverage'] } }).insights.order.slice(0, 2)).toEqual(['pace', 'gaps']);
  await app.close();
});
