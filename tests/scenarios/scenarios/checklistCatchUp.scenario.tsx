// Majd's test pass (~/Documents/revisely-android/testing-checklist.md), scenarios 2, 4 and 5,
// on accounts loaded the way he loads them (Settings → Testing → Load test scenario, RESET-3):
// the leftovers Home offers, Add to today, catch-up credit (SESS-7) and the streak's grace
// (SESS-6), read off Home and driven through the session as a finger would.
//
// Every scenario is loaded on Thursday Nov 5 2026 at noon in Chicago (D = 2026-11-05), so its
// days are fixed and the expected pages below are worked out by hand from its plan
// (functions/src/testScenarios.ts).

import type { ReactElement } from 'react';
import { pagesRange } from '../harness/account';
import { setNow } from '../harness/clock';
import { ActivityDayView, activityStack, flatText, Home, homeStack } from '../harness/screens';
import { aheadAt, catchUpWhat, place, plain, startsAt } from '../harness/words';
import { addDays, scenarioPhone } from '../harness/testScenario';
import type { Booted, OpenApp } from '../harness/phone';
import type { RevoContext } from '../../../src/lib/revo/types';
import type { HistoryItem } from '../../../src/lib/streakFromItems';

type AheadCredit = typeof import('../../../src/lib/aheadCredit');
type ActivityHistory = typeof import('../../../src/lib/activityHistory');

interface StreakProbe {
  /** The revision day Revo (and Home) are on. */
  day: string;
  /** The Activity items Home's streak read, shared with Revo (null: both use the logs). */
  history: readonly HistoryItem[] | null;
  /** Revo's context, built as RevoHost builds it. */
  revo: () => RevoContext | null;
}
const probe = globalThis as unknown as { __streakProbe?: StreakProbe };

/** Home, with Revo's context hook mounted beside it as RevoHost mounts it. */
function homeWithRevo(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  const { useRevoContext } = req<typeof import('../../../src/lib/revo/useRevoContext')>('src/lib/revo/useRevoContext');
  const { useSharedActivityHistory } = req<ActivityHistory>('src/lib/activityHistory');
  const { useApp } = req<typeof import('../../../src/context/AppContext')>('src/context/AppContext');
  function Probe() {
    const { day, build } = useRevoContext();
    const { user } = useApp();
    probe.__streakProbe = { day, revo: build, history: useSharedActivityHistory(user?.id, day) };
    return null;
  }
  return React.createElement(React.Fragment, null, homeStack(mods), React.createElement(Probe));
}

/** A history's items, by id, the day each counts for and their pages. */
function itemsKey(items: readonly HistoryItem[]): string {
  return items
    .map((x) => `${x.id}|${x.countsFor}|${x.pages.join('.')}`)
    .sort()
    .join(',');
}

/** The pages credited to `day` (its own session's and those revised for it on other days). */
function creditedTo(app: OpenApp, day: string): number[] {
  const ahead = app.mods.require<AheadCredit>('src/lib/aheadCredit');
  return [...ahead.creditedOnDay(app.app.logs, day)].sort((a, b) => a - b);
}

async function addToToday(app: OpenApp, home: Home): Promise<void> {
  await home.tap('today-carry-over');
  await app.until(() => home.catchUp() == null, 'the leftovers to be added to today');
  await app.untilSynced();
}

// Partly done today: Juz 29–30 (pp. 562–604), five a day from D−5. D−5…D−2 done (562–581),
// D−1 left at 582–584 of 582–586, today 587–591 with 587 and 588 revised.
describe('4. Partly done today', () => {
  it('[CARRY-1] [SESS-1] Home offers yesterday’s two pages, and today’s session continues at its third page with the first two checked', async () => {
    const { app } = await scenarioPhone('partial-today');
    const home = new Home(app);
    await home.ready();
    expect(plain(home.catchUp())).toBe(`Left yesterday · ${catchUpWhat(pagesRange(585, 586))}`);
    expect(plain(home.title())).toBe(`Continue at ${place(589)}`);
    expect(home.today()).toContain('2 of 5');
    expect(home.cta()).toBe('Continue revision');

    const session = await home.startSession();
    expect(session.pages()).toEqual(pagesRange(587, 591));
    expect(session.current()).toBe(589);
    expect(await session.isChecked()).toBe(false);
    await session.swipeBack();
    expect(session.current()).toBe(588);
    expect(await session.isChecked()).toBe(true);
    await session.swipeBack();
    expect(session.current()).toBe(587);
    expect(await session.isChecked()).toBe(true);
    await session.back();
    await app.close();
  });

  it('[SESS-6] [CARRY-2] [SESS-7] the streak shows its grace; revising yesterday’s two pages brings it back at once, and today’s last page keeps their credit', async () => {
    const { app, D } = await scenarioPhone('partial-today');
    const home = new Home(app);
    await home.ready();
    // Yesterday was left at 3 of 5 after four days done: the four-day streak, dimmed, with a ring.
    await home.untilStreak(4, true);
    expect(home.streak().ring).toBe('60 percent revised');

    // Keep daily amount: the two leftovers come first, and today keeps its size.
    await addToToday(app, home);
    const session = await home.startSession();
    expect(session.pages()).toEqual([585, 586, 587, 588, 589]);
    expect(session.current()).toBe(585);
    await session.swipe();
    // The session saves itself every few seconds: 585 is saved before 586 is revised.
    await app.idle(6000);
    await app.untilSynced();
    await session.swipe();
    await session.back();
    await app.untilSynced();

    // They count for yesterday, not today (SESS-7): yesterday is whole, today is not done by them.
    expect(creditedTo(app, addDays(D, -1))).toEqual(pagesRange(582, 586));
    expect(creditedTo(app, D)).toEqual([587, 588]);
    expect(plain(home.title())).toBe(`Continue at ${place(589)}`);
    // The streak is back at once: yesterday, and the four days before it.
    await home.untilStreak(5);

    // Today's last page: today is done, and counts too.
    const rest = await home.startSession();
    expect(rest.current()).toBe(589);
    await rest.swipe();
    expect(rest.endCard()).toMatch(/Revision complete/);
    await rest.back();
    await app.untilSynced();
    // Saving today's last page keeps the catch-up credit saved before it.
    expect(creditedTo(app, addDays(D, -1))).toEqual(pagesRange(582, 586));
    expect(home.done()).toBe('5 pages');
    // Done: no button on Home (HOME-16); the day's session is in Activity, on its day (HOME-4).
    expect(home.cta()).toBeNull();
    await app.close();
  });

  // Today's session was saved with its five pages (587–591) before Add to today; Keep daily amount
  // then moves 590 and 591 to tomorrow. They leave the session's assigned pages (the rules let the
  // list shrink), so today counts once its own pages are done. (Fixed Nov 2026: they stayed, Home
  // said Done, and the streak didn't count today.)
  it('[SESS-2] [CARRY-2] a session started before Add to today: finished, today counts toward the streak, with only its own pages assigned', async () => {
    const { app } = await scenarioPhone('partial-today');
    const home = new Home(app);
    await home.ready();
    await home.untilStreak(4, true);
    await addToToday(app, home);
    const session = await home.startSession();
    await session.swipeThrough(3);
    await session.back();
    await app.untilSynced();
    await home.untilStreak(5);
    const rest = await home.startSession();
    await rest.swipe();
    await rest.back();
    await app.untilSynced();
    expect(home.done()).toBe('5 pages');
    await home.untilStreak(6);
    const svc = app.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
    const onServer = await app.act(() => svc.getSession('2026-11-05', app.uid));
    expect(onServer?.assignedPages).toEqual([587, 588, 589]);
    await app.close();
  });

  // D4 (Majd, Nov 7 2026): a day restored in its grace window counts as on time from then on, so the
  // six it brought back is still six the next morning. Home, Revo and the widget all read it from
  // the Activity items (lib/streakFromItems); until it fell back to one (the run behind yesterday
  // counted only days done on their own day).
  it('[SESS-6] [SESS-2] the next morning the streak yesterday’s pages brought back is still six, on Home, in Revo and on the widget', async () => {
    const { phone, app, D } = await scenarioPhone('partial-today');
    let home = new Home(app);
    await home.ready();
    await home.untilStreak(4, true);
    await addToToday(app, home);
    const session = await home.startSession();
    await session.swipeThrough(3);
    await session.back();
    await app.untilSynced();
    await home.untilStreak(5);
    const rest = await home.startSession();
    await rest.swipe();
    await rest.back();
    await app.untilSynced();
    expect(home.done()).toBe('5 pages');
    await home.untilStreak(6);
    await app.close();

    // Friday at 8:00, nothing revised yet.
    setNow('2026-11-06 08:00');
    const friday = addDays(D, 1);
    const next = await phone.open(homeWithRevo);
    home = new Home(next);
    await home.ready();
    // The logs, read until the items load, count every day done as on time: they say six either
    // way. So wait for Home's streak to read the items the server holds, yesterday's catch-up among them.
    const { loadActivityHistory, withPhoneSessions } = next.mods.require<ActivityHistory>('src/lib/activityHistory');
    const onServer = await next.act(() => loadActivityHistory(friday));
    expect(onServer.filter((x) => x.day === D && x.countsFor === addDays(D, -1)).flatMap((x) => x.pages).sort()).toEqual([585, 586]);
    await next.until(
      () => probe.__streakProbe?.day === friday && probe.__streakProbe.history != null && itemsKey(probe.__streakProbe.history) === itemsKey(onServer),
      'Home’s streak to read the Activity items',
      20_000,
    );
    await next.idle(300);
    expect(home.streak()).toEqual({ days: 6, grace: false, ring: null });
    // Revo is told the same streak.
    expect(probe.__streakProbe!.revo()?.streak).toEqual({ days: 6, atRisk: null });
    // And the widget's Friday, built as WidgetSync builds it.
    const { buildWidgetSnapshot } = next.mods.require<typeof import('../../../src/lib/widgets/snapshot')>('src/lib/widgets/snapshot');
    const { getQuranData } = next.mods.require<typeof import('../../../src/lib/quranData')>('src/lib/quranData');
    const a = next.app;
    const widget = buildWidgetSnapshot({
      signedIn: true,
      user: a.user,
      onboardingComplete: a.onboardingComplete,
      pages: a.pages,
      logs: a.logs,
      quranData: getQuranData(),
      accent: 'indigo',
      now: new Date(),
      history: withPhoneSessions(onServer, a.logs, Date.now()),
    });
    expect([widget.days[0].day, widget.days[0].streak]).toEqual([friday, 6]);
    await next.close();
  });

  it('[SESS-6] today’s own pages alone don’t bring the streak back; revising yesterday’s pages afterwards still does', async () => {
    const { app, D } = await scenarioPhone('partial-today');
    const home = new Home(app);
    await home.ready();
    await home.untilStreak(4, true);

    const session = await home.startSession();
    expect(session.current()).toBe(589);
    await session.swipeThrough(3);
    expect(session.endCard()).toMatch(/Revision complete/);
    await session.back();
    await app.untilSynced();
    expect(home.done()).toBe('5 pages');
    expect(creditedTo(app, D)).toEqual(pagesRange(587, 591));
    // Today is done, yesterday still missed: today's own pages don't bring the run back.
    await app.until(() => !home.streak().grace, 'the streak to take today in');
    expect(home.streak().days).toBeLessThan(5);

    // Yesterday's two pages are still offered until today ends (SESS-6), and revising them
    // restores the run: yesterday, the four days before it, and today.
    expect(plain(home.catchUp())).toBe(`Left yesterday · ${catchUpWhat(pagesRange(585, 586))}`);
    await addToToday(app, home);
    const catchUp = await home.startSession();
    expect(catchUp.pages()).toEqual(expect.arrayContaining([585, 586]));
    while (catchUp.current() !== 585) await catchUp.swipeBack();
    await catchUp.swipe();
    await catchUp.swipe();
    await catchUp.back();
    await app.untilSynced();
    expect(creditedTo(app, addDays(D, -1))).toEqual(pagesRange(582, 586));
    await home.untilStreak(6);
    await app.close();
  });
});

// Missed days: Juz 30 (pp. 582–604), three a day from D−10; sessions D−10 to D−3, none since.
// D−2 is 583–585, D−1 586–588, today 589–591.
describe('5. Missed days', () => {
  it('[CARRY-1] [SCHED-5] [SESS-6] Home offers both missed days’ pages in one line; today keeps its own pages; two missed days break the streak', async () => {
    const { app } = await scenarioPhone('missed-days');
    const home = new Home(app);
    await home.ready();
    expect(plain(home.catchUp())).toBe(`Missed 2 days · ${catchUpWhat(pagesRange(583, 588))}`);
    expect(plain(home.title())).toBe(`Starts at ${place(589)}`);
    expect(home.ring()).toMatch(/\b3 pages/);
    expect(home.cta()).toBe('Start revision');
    // No grace: two days missed in a row.
    await home.untilStreak(0);
    await app.idle(1000);
    expect(home.streak()).toEqual({ days: 0, grace: false, ring: null });
    await app.close();
  });

  // Keep daily amount with more missed pages than the day holds (D1, Majd, Nov 7 2026): today is
  // the oldest missed pages alone, as many as it holds (Dec 19 2026), and revising them finishes today.
  it('[CARRY-4] [CARRY-2] [SESS-7] [SESS-6] Add to today: the oldest missed pages are today’s alone; revised, they count for their own day, today is done, and the old streak doesn’t come back', async () => {
    const { app, D } = await scenarioPhone('missed-days');
    const home = new Home(app);
    await home.ready();
    await addToToday(app, home);
    expect(plain(home.title())).toMatch(startsAt(583));
    const session = await home.startSession();
    // D−2's three; D−1's go on tomorrow (CARRY-2).
    expect(session.pages()).toEqual(pagesRange(583, 585));
    await session.swipeThrough(3);
    expect(session.endCard()).toMatch(/Revision complete/);
    await session.back();
    await app.untilSynced();
    expect(creditedTo(app, addDays(D, -2))).toEqual([583, 584, 585]);
    expect(creditedTo(app, addDays(D, -1))).toEqual([]);
    expect(creditedTo(app, D)).toEqual([]);
    expect(home.done()).toBe('3 pages');
    // Done: no button on Home (HOME-16); the day's session is in Activity, on its day (HOME-4).
    expect(home.cta()).toBeNull();
    // Today's own three (589–591) are tomorrow's now.
    expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 589));
    // The eight days before the two missed ones don't come back: today alone (yesterday's pages are still to come).
    await home.untilStreak(1);
    await app.idle(1500);
    expect(home.streak()).toEqual({ days: 1, grace: false, ring: null });
    await app.close();
  });

  // Majd, Dec 10 2026: yesterday's pages added to today (Keep daily amount) opened as "Revising ahead · Wed" on a
  // Thursday, and once he had revised them Coverage said Al-Anbiya wasn't revised yet: each save's re-derive of the
  // pages from the logs (lib/algorithm recomputePagesFromLogs) read a session's own pages and not its catch-up credit.
  it('[SESS-7] [AHEAD-6] [CARRY-2] caught up today: the session reads as today’s, not ahead, and the pages are revised today wherever recency shows', async () => {
    const { phone, app, D } = await scenarioPhone('missed-days');
    const home = new Home(app);
    await home.ready();
    await addToToday(app, home);
    const counts = (on: OpenApp = app) => pagesRange(583, 585).map((n) => on.app.pages.find((p) => p.pageNumber === n)?.totalRevisionCount ?? 0);
    const before = counts();
    const session = await home.startSession();
    expect(session.pages()).toEqual(pagesRange(583, 585));
    const title = () => flatText(app.screen.getByTestId('session-title', { includeHiddenElements: true }));
    expect(title()).not.toMatch(/ahead/i);
    expect(title()).toMatch(/0\s*\/\s*3$/);
    await session.swipeThrough(3);
    await session.back();
    await app.untilSynced();
    expect(creditedTo(app, addDays(D, -2))).toEqual([583, 584, 585]);
    await app.close();
    // Opened again: the launch's re-derive of the pages from the logs (AppContext's self-heal; pull to refresh and an
    // unchecked page do the same) keeps them revised today. It set them back to never revised, which Last revised and
    // the shelf read (Majd's Al-Anbiya).
    const again = await phone.open(homeStack);
    await new Home(again).ready();
    const { lastRevisedInput } = again.mods.require<typeof import('../../../src/lib/lastRevised')>('src/lib/lastRevised');
    const lastOf = () => pagesRange(583, 585).map((p) => lastRevisedInput(again.app.user, again.app.pages, D).last(p));
    await again.until(() => again.app.pages.length > 0 && again.app.logs.length > 0, 'the pages and the logs');
    await again.untilSynced();
    // Revised today once the launch has read them, and they stay so: nothing that runs after sets them back. On Dec 18 2026
    // develop set them back to the days before within 2 s in 5 runs of 80 (0 of 80 before #1507), so this waits for today's
    // dates, then checks they last.
    await again.until(() => lastOf().every((d) => d === D), 'the pages revised today');
    await again.idle(2000);
    expect(lastOf()).toEqual(pagesRange(583, 585).map(() => D));
    expect(counts(again)).toEqual(before.map((n) => n + 1));
    await again.close();
  });

  // Majd, Dec 11 2026: "make sure that revising ahead or revising things that you missed from before, is all being
  // taken into account when it comes to everything on the activity page". The calendar read a day's own session alone,
  // and a session that caught up only earlier days has no pages of its own: today, filled by Keep daily amount with the
  // missed pages and all of them revised, stayed unshaded.
  it('[SESS-7] [CARRY-2] [AHEAD-6] caught up today: the calendar shades today, and today’s Revised names the days they were for', async () => {
    const { phone, app, D } = await scenarioPhone('missed-days');
    const home = new Home(app);
    await home.ready();
    await addToToday(app, home);
    const session = await home.startSession();
    expect(session.pages()).toEqual(pagesRange(583, 585));
    await session.swipeThrough(3);
    await session.back();
    await app.untilSynced();
    await app.close();

    const a = await phone.open(activityStack);
    const day = new ActivityDayView(a);
    await day.open(D);
    await a.until(() => a.screen.queryAllByTestId('activity-credit').length === 1, 'a line for the day caught up');
    expect(a.screen.getAllByTestId('activity-credit').map((el) => plain(flatText(el)))).toEqual([
      "Catch-up for Tuesday 3 November: An-Naba to 'Abasa",
    ]);
    const nav = a.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
    await a.act(async () => {
      nav.current.navigate('Activity');
    });
    await a.until(() => a.screen.queryByTestId('activity-blocks-views') != null, 'Activity');
    // The week strip, as the one Activity tab shows it (ACT-35): each day's disc says how much of it was revised.
    const cell = (d: string) => a.screen.queryByTestId(`calendar-day-${d}`, { includeHiddenElements: true })?.props.accessibilityLabel as string | undefined;
    // Today shaded whole; the missed days had nothing revised on them (their pages were, today).
    await a.until(() => cell(D) === 'Thursday 5 November, revised 100 percent', 'today shaded as revised');
    expect([cell(addDays(D, -1)), cell(addDays(D, -2))]).toEqual(['Wednesday 4 November', 'Tuesday 3 November']);
    await a.close();
  });

  it('[CARRY-4] [CARRY-2] added and still not revised the next day, with more still waiting: they go on it first, before the rest', async () => {
    const { phone, app, D } = await scenarioPhone('missed-days');
    let home = new Home(app);
    await home.ready();
    await addToToday(app, home);
    await app.close();
    // Friday: Thursday's three, not revised, go first; D−1's three wait for Saturday. Nothing is offered meanwhile.
    setNow('2026-11-06 12:00');
    const next = await phone.open(homeStack);
    home = new Home(next);
    await home.ready();
    expect(addDays(D, 1)).toBe('2026-11-06');
    await next.until(() => next.app.user?.carryOver?.day === '2026-11-06', 'the waiting pages to go on Friday');
    await next.untilSynced();
    expect(home.catchUp()).toBeNull();
    const session = await home.startSession();
    expect(session.pages()).toEqual(pagesRange(583, 585));
    await next.close();
  });
});

// Beginner: Juz 30, two a day from D−7: D−7 582–583, D−6 584–585, D−5 586–587 (missed),
// D−4 588–589, D−3 590–591 (590 only), D−2 592–593 (missed), D−1 594–595, today 596–597.
describe('2. Beginner', () => {
  // Three leftovers for a two-page day: with Keep daily amount, today is the two oldest alone (D1,
  // Majd, Nov 7 2026: "let it be missed pages only"; Dec 19 2026: today keeps its size), the third
  // waits for tomorrow, and today's own pages are tomorrow's.
  it('[CARRY-1] [CARRY-2] [SESS-7] [SESS-6] Home offers D−3’s and D−2’s pages; added, today is the two oldest alone; revised, today is done and counts, and they count for their days', async () => {
    const { app, D } = await scenarioPhone('beginner');
    const home = new Home(app);
    await home.ready();
    // Pages revised in the last three days (590, 594, 595) are never offered.
    expect(plain(home.catchUp())).toBe(`Left 2 days · ${catchUpWhat(pagesRange(591, 593))}`);
    // D−1 was done: no grace, a one-day streak.
    await home.untilStreak(1);

    await addToToday(app, home);
    const session = await home.startSession();
    expect(session.pages()).toEqual([591, 592]);
    await session.swipeThrough(2);
    expect(session.endCard()).toMatch(/Revision complete/);
    await session.back();
    await app.untilSynced();
    expect(creditedTo(app, addDays(D, -3))).toEqual([590, 591]);
    expect(creditedTo(app, addDays(D, -2))).toEqual([592]);
    expect(creditedTo(app, D)).toEqual([]);
    expect(home.done()).toBe('2 pages');
    // Done: no button on Home (HOME-16); the day's session is in Activity, on its day (HOME-4).
    expect(home.cta()).toBeNull();
    expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 596));
    // D−1 and today. D−2 is not whole yet (593 waits for tomorrow).
    await home.untilStreak(2);
    await app.idle(1500);
    expect(home.streak()).toEqual({ days: 2, grace: false, ring: null });
    await app.close();
  });

  it('[AHEAD-3] [AHEAD-2] [AHEAD-4] [SESS-4] today’s own pages, moved to tomorrow: Keep going from the end card revises them, credited to tomorrow', async () => {
    const { app, D } = await scenarioPhone('beginner');
    const home = new Home(app);
    await home.ready();
    await addToToday(app, home);
    const session = await home.startSession();
    await session.swipeThrough(2);
    expect(session.endCard()).toMatch(/Revision complete/);
    // Tomorrow alone: today's own two pages.
    await session.keepGoing();
    expect(session.pages()).toEqual([596, 597]);
    await session.swipeThrough(2);
    await session.back();
    await app.untilSynced();
    expect(creditedTo(app, addDays(D, 1))).toEqual([596, 597]);
    // Today's four: its two, and tomorrow's two revised ahead. Tomorrow is done: Home goes on to Saturday.
    expect(home.done()).toBe('4 pages');
    expect(plain(home.ahead())).toMatch(aheadAt('Sat', 598));
    await app.close();
  });
});
