// The Activity page's panel (BEHAVIOUR.md ACT-45, ACT-46; Revisely Dev; Majd's pick of the hierarchy mocks, Nov 29 2026: "The week
// opens into the day", "After a swipe: the same weekday is picked", "This week is the last one you can swipe to"): the real
// Activity screen against the emulators. The week and the picked day are one panel, the sections one short line each, and the
// days swipe back week by week, as far as the account goes.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { Home, activityStack, flatText, homeStack } from '../harness/screens';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { setServerDoc, timestamp } from '../harness/serverDocs';

const HIDDEN = { includeHiddenElements: true };
const shows = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ').replace(/‑/g, '-') : null;
};
const label = (app: OpenApp, testID: string) => (app.screen.queryByTestId(testID)?.props.accessibilityLabel as string | undefined)?.replace(/ /g, ' ').replace(/‑/g, '-');
const picked = (app: OpenApp) =>
  app.screen
    .queryAllByTestId(/^calendar-day-\d/)
    .filter((el) => el.props.accessibilityState?.selected === true)
    .map((el) => (el.props.testID as string).slice('calendar-day-'.length));
const flat = (app: OpenApp, testID: string) => Object.assign({}, ...[app.screen.getByTestId(testID, HIDDEN).props.style].flat(Infinity).filter(Boolean)) as Record<string, unknown>;

async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => shows(app, testID), testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

/** A sideways swipe on the week's days. */
async function swipe(app: OpenApp, dx: number): Promise<void> {
  const { State } = app.mods.require<typeof import('react-native-gesture-handler')>('react-native-gesture-handler');
  const { fireGestureHandler, getByGestureTestId } = app.mods.require<typeof import('react-native-gesture-handler/jest-utils')>('react-native-gesture-handler/jest-utils');
  await app.act(async () => {
    fireGestureHandler(getByGestureTestId('week-swipe'), [
      { state: State.BEGAN },
      { state: State.ACTIVE, translationX: Math.sign(dx) * 14 },
      { state: State.ACTIVE, translationX: dx },
      { state: State.END, translationX: dx, velocityX: 0 },
    ]);
  });
  await app.idle(50);
}

/** An account made on `made` with juz 30 memorized, five pages a day, revised by hand on `days`. */
async function account(made: string, days: string[], now: string, more: object = {}): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow(`${made} 12:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5, ...more } });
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
  if (days.length > 0) for (const p of [582, 583, 584, 585, 586]) await setServerDoc(`users/${uid}/pages/${p}`, { lastRevisedAt: timestamp(`${days[days.length - 1]}T18:00:00.000Z`) });
  setNow(now);
  return phone;
}

function devActivity(mods: Booted) {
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
  await app.until(() => shows(app, 'calendar-strip'), 'Activity');
  return app;
}

it('[ACT-45] the week and the picked day are one panel, its column running into the card, and the sections are one short line each', async () => {
  // Friday 27 November: the five pages of Monday to Wednesday and today.
  const phone = await account('2026-11-02', ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-27'], '2026-11-27 19:00');
  phone.storage.set('@revisely_ramadan_theme:v1', 'off');
  const app = await openActivity(phone);
  await app.until(() => text(app, 'preview-ring-figure') === '5 of 5 revised', 'today’s card');

  // Today's column, on the panel's grey, over a card of the same grey.
  expect(picked(app)).toEqual(['2026-11-27']);
  expect(flat(app, 'calendar-column').backgroundColor).toBe(flat(app, 'calendar-preview').backgroundColor);
  expect(text(app, 'preview-date')).toBe('Friday 27 November');
  expect(text(app, 'preview-place')).toMatch(/^An-Naba to /);
  expect(text(app, 'preview-time-text')).toBe('12 min');
  expect(text(app, 'calendar-week-line')).toBe('4 of 5 days revised');
  expect(label(app, 'preview-open')).toMatch(/^Friday 27 November\. 5 of 5 revised, An-Naba to .*\. 12 min$/);

  // A tap on Thursday moves the column there, and its card says nothing was done; the whole card opens the day.
  await tap(app, 'calendar-day-2026-11-26');
  expect(picked(app)).toEqual(['2026-11-26']);
  expect(text(app, 'preview-date')).toBe('Thursday 26 November');
  expect(text(app, 'preview-nothing')).toBe('Nothing logged this day.');
  expect(app.screen.getAllByTestId('calendar-column')).toHaveLength(1);

  // "Your revision": a row is its name, its figure and ›, with no grey line under the name.
  await app.until(() => shows(app, 'insights-row-coverage-figure'), 'the rows');
  expect(text(app, 'activity-sections-list')).toMatch(/^Your revision/);
  for (const row of ['coverage']) {
    expect(shows(app, `insights-row-${row}`)).toBe(true);
    expect(shows(app, `insights-row-${row}-line`)).toBe(false);
    expect(app.screen.getByTestId(`insights-row-${row}-name`).props.numberOfLines).toBe(1);
  }
  await tap(app, 'preview-open');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.until(() => nav.current.getCurrentRoute()?.name === 'ActivityDay', 'the day');
  expect(nav.current.getCurrentRoute().params).toMatchObject({ date: '2026-11-26' });
  await app.close();
});

it('[ACT-45] today before anything is revised says how many pages it has and where to start, as Home does, and goes once a page is revised', async () => {
  const phone = await account('2026-11-02', ['2026-11-23'], '2026-11-27 08:00');
  let app = await openActivity(phone);
  await app.until(() => shows(app, 'preview-ring'), 'today’s plan on the card');
  expect(text(app, 'preview-ring-figure')).toBe('0 of 5 revised');
  const place = text(app, 'preview-place')!;
  expect(place).toMatch(/^Starts at /);
  // Yesterday had nothing: no plan is claimed for it.
  await tap(app, 'calendar-day-2026-11-26');
  expect(shows(app, 'preview-ring')).toBe(false);
  await app.close();

  // Home says the same, and revising takes it away.
  const h = await phone.open(homeStack);
  const home = new Home(h);
  await home.ready();
  expect((home.title() ?? '').replace(/\u00a0/g, ' ').replace(/\u2011/g, '-')).toContain(place);
  const session = await home.startSession();
  await session.swipeThrough(5);
  await session.back();
  await h.untilSynced();
  await h.close();
  app = await openActivity(phone);
  await app.until(() => text(app, 'preview-ring-figure') === '5 of 5 revised', 'today revised');
  expect(text(app, 'preview-place')).not.toMatch(/^Starts at/);
  await app.close();
});

it('[ACT-45] today before anything is revised: the ring dashed, never an empty circle; one ayah memorized says "1 ayah memorized", never "1 page"', async () => {
  // Majd, Dec 4 2026: "the empty circle is bad ui tbh if i haven't started yet"; the card said "1 page memorized" for one ayah.
  const phone = await account('2026-11-02', ['2026-11-23'], '2026-11-27 08:00');
  const first = await phone.open(devActivity);
  const uid = first.uid;
  await first.close();
  await setServerDoc(`users/${uid}/memorizations/2026-11-27`, { day: '2026-11-27', pages: [282], verses: [17001], occurredAt: 0, updatedAt: 0, v: 1 });
  const app = await openActivity(phone);
  await app.until(() => shows(app, 'preview-ring'), 'today’s plan on the card');
  expect(text(app, 'preview-ring-figure')).toBe('0 of 5 revised');
  expect(shows(app, 'progress-ring-dashed')).toBe(true);
  expect(shows(app, 'progress-ring-arc')).toBe(false);
  await app.until(() => /1 ayah memorized/.test(text(app, 'activity-calendar') ?? ''), 'one ayah memorized');
  expect(text(app, 'activity-calendar')).not.toMatch(/1 page memorized/);
  await app.close();
});

it('[MEM-5] Revisely Dev: the day’s Memorized is one line, where and how much, and it opens the page with that ayah highlighted', async () => {
  // Majd, Dec 4 2026: "it should rly just be one line saying what i memorized and where"; "i expected to see that one verse that i
  // memorized highlited".
  const phone = await account('2026-11-02', ['2026-11-23'], '2026-11-27 08:00');
  const first = await phone.open(devActivity);
  const uid = first.uid;
  await first.close();
  await setServerDoc(`users/${uid}/memorizations/2026-11-27`, { day: '2026-11-27', pages: [282], verses: [17001], occurredAt: 0, updatedAt: 0, v: 1 });
  const app = await phone.open((mods) => {
    mods.require<{ setMemorizedLineForTests: (on: boolean) => void }>('src/lib/release/memorizedLine').setMemorizedLineForTests(true);
    return devActivity(mods);
  });
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.navigate('ActivityDay', { date: '2026-11-27' });
  });
  await app.until(() => shows(app, 'activity-memorized-chip-282'), 'the Memorized entry');
  expect(text(app, 'activity-memorized-chip-282')).toBe('Al-Isra, 1st page · start · 1 ayah');
  expect(text(app, 'activity-block-memorized')).not.toMatch(/of the Quran in all|memorized in all|to go/);
  expect(label(app, 'activity-block-memorized-header')).toBe('Memorized, 1 ayah');
  await tap(app, 'activity-memorized-chip-282');
  await app.until(() => nav.current.getCurrentRoute()?.name === 'QuranReader', 'the page');
  expect(nav.current.getCurrentRoute().params).toMatchObject({ pageNumber: 282, highlight: { sura: 17, ayah: 1 } });
  await app.close();
});

it('[ACT-46] the days swipe back week by week to the account’s first and never past this one; the same weekday is picked; Today comes back', async () => {
  // Made on Monday 2 November, revised every day of the week of the 15th and on two of this week's.
  const days = ['2026-11-04', '2026-11-11', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-23', '2026-11-25'];
  const phone = await account('2026-11-02', days, '2026-11-25 19:00');
  phone.storage.set('@revisely_ramadan_theme:v1', 'off');
  const app = await openActivity(phone);
  await app.until(() => text(app, 'calendar-week-line') === '2 of 4 days revised', 'this week');
  expect(text(app, 'calendar-strip-title')).toBe('This week');
  expect(shows(app, 'calendar-today')).toBe(false);

  // Forward there is nothing: this week stays.
  await swipe(app, -600);
  expect(text(app, 'calendar-strip-title')).toBe('This week');
  expect(picked(app)).toEqual(['2026-11-25']);

  // Back a week: Wednesday again, the week's own name and count.
  await swipe(app, 600);
  expect(text(app, 'calendar-strip-title')).toMatch(/^15–21 November/);
  expect(text(app, 'calendar-week-line')).toBe('7 of 7 days revised');
  expect(picked(app)).toEqual(['2026-11-18']);
  expect(text(app, 'preview-date')).toMatch(/^Wednesday 18 November/);
  expect(text(app, 'preview-ring-figure')).toBe('5 of 5 revised');

  // A day picked there is the weekday the next swipe keeps; a week across two months is named by both.
  await tap(app, 'calendar-day-2026-11-16');
  await swipe(app, 600);
  expect(text(app, 'calendar-strip-title')).toMatch(/^8–14 November/);
  expect(picked(app)).toEqual(['2026-11-09']);
  await swipe(app, 600);
  expect(text(app, 'calendar-strip-title')).toMatch(/^1–7 November/);
  expect(picked(app)).toEqual(['2026-11-02']);
  // Counted from the first revision, the 4th (ACT-31).
  expect(text(app, 'calendar-week-line')).toBe('1 of 4 days revised');
  // The account's first week: no further back.
  await swipe(app, 600);
  expect(text(app, 'calendar-strip-title')).toMatch(/^1–7 November/);

  // Forward one, then Today: this week, today picked.
  await swipe(app, -600);
  expect(text(app, 'calendar-strip-title')).toMatch(/^8–14 November/);
  await tap(app, 'calendar-today');
  expect(text(app, 'calendar-strip-title')).toBe('This week');
  expect(picked(app)).toEqual(['2026-11-25']);
  expect(shows(app, 'calendar-today')).toBe(false);

  // Landing on this week on a weekday still to come picks today: never a day that hasn't come.
  await swipe(app, 600);
  await tap(app, 'calendar-day-2026-11-20');
  await swipe(app, -600);
  expect(picked(app)).toEqual(['2026-11-25']);

  // With VoiceOver, the week's name steps the weeks.
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId('calendar-strip-title'), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  });
  expect(text(app, 'calendar-strip-title')).toMatch(/^15–21 November/);
  expect(picked(app)).toEqual(['2026-11-18']);
  await app.close();
});

it('[ACT-46] [ACT-36] a week the page hasn’t read yet says nothing of its days until it has', async () => {
  // Made in May: the page reads 90 days at first, to 27 August. Every Wednesday revised, since May.
  const days: string[] = [];
  for (let d = Date.UTC(2026, 4, 6); d <= Date.UTC(2026, 10, 25); d += 7 * 86_400_000) days.push(new Date(d).toISOString().slice(0, 10));
  const phone = await account('2026-05-04', days, '2026-11-25 19:00');
  const app = await openActivity(phone);
  await app.until(() => text(app, 'calendar-week-line') === '1 of 4 days revised', 'this week');
  const said = new Set<string>();
  for (let back = 1; back <= 16; back++) {
    await swipe(app, 600);
    const day = new Date(Date.UTC(2026, 10, 25) - back * 7 * 86_400_000).toISOString().slice(0, 10);
    expect(picked(app)).toEqual([day]);
    said.add(text(app, 'calendar-week-line') ?? '');
    await app.until(() => text(app, 'calendar-week-line') === '1 of 7 days revised', `the week of ${day} read`);
    expect(text(app, 'preview-ring-figure')).toBe('5 of 5 revised');
  }
  // Read, or not said: never "0 of 7".
  expect([...said].filter((s) => s.trim() !== '' && s !== '1 of 7 days revised')).toEqual([]);
  await app.close();
});

it('[ACT-46] [ACT-36] opened again and then with no connection, every week the phone kept says its days, and the week before them nothing', async () => {
  // As above: every Wednesday revised since May, and the page reads 90 days, to 27 August.
  const days: string[] = [];
  for (let d = Date.UTC(2026, 4, 6); d <= Date.UTC(2026, 10, 25); d += 7 * 86_400_000) days.push(new Date(d).toISOString().slice(0, 10));
  const phone = await account('2026-05-04', days, '2026-11-25 19:00');
  // The first visit: the phone keeps what it read.
  const first = await openActivity(phone);
  await first.until(() => text(first, 'calendar-week-line') === '1 of 4 days revised', 'this week');
  await first.close();

  const app = await openActivity(phone);
  await app.until(() => text(app, 'calendar-week-line') === '1 of 4 days revised', 'this week again');
  await phone.goOffline();
  // To the week of 30 August. From that of 6 September on, the page asks for the weeks before 27 August, and gets no answer.
  for (let back = 1; back <= 12; back++) {
    await swipe(app, 600);
    const day = new Date(Date.UTC(2026, 10, 25) - back * 7 * 86_400_000).toISOString().slice(0, 10);
    expect(picked(app)).toEqual([day]);
    expect([day, text(app, 'calendar-week-line')]).toEqual([day, '1 of 7 days revised']);
    expect(text(app, 'preview-ring-figure')).toBe('5 of 5 revised');
  }
  await swipe(app, 600);
  expect((text(app, 'calendar-week-line') ?? '').trim()).toBe('');
  await app.close();
});
