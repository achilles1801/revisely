// Keep daily amount when the missed pages fill today (D1, Majd, Nov 7 2026: "if they have keep
// daily amount then we should honor that and let it be missed pages only, and if they wanna do
// today's pages then they can click revise ahead"). Today is the missed pages alone; revising them
// finishes today and counts it; today's own pages are tomorrow's, revised ahead.
//
// Plan from Monday Nov 2 2026, five a day over pages 1–20: Mon 1–5, Tue 6–10, Wed 11–15,
// Thu 16–20. Monday and Tuesday are done; Wednesday is missed entirely.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { Home, homeStack } from '../harness/screens';
import { Phone, OpenApp } from '../harness/phone';
import { aheadAt, catchUpWhat, plain } from '../harness/words';

type AheadCredit = typeof import('../../../src/lib/aheadCredit');

function creditedTo(app: OpenApp, day: string): number[] {
  const ahead = app.mods.require<AheadCredit>('src/lib/aheadCredit');
  return [...ahead.creditedOnDay(app.app.logs, day)].sort((a, b) => a - b);
}

async function openHome(phone: Phone, at: string): Promise<{ app: OpenApp; home: Home }> {
  setNow(at);
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  return { app, home };
}

async function reviseToday(phone: Phone, at: string): Promise<void> {
  const { app, home } = await openHome(phone, at);
  const session = await home.startSession();
  await session.swipeThrough();
  await session.back();
  await app.untilSynced();
  await app.close();
}

/** Monday and Tuesday done, Wednesday missed: Thursday morning. */
async function missedWednesday(): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow('2026-11-02 08:00');
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await app.close();
  await reviseToday(phone, '2026-11-02 20:00');
  await reviseToday(phone, '2026-11-03 20:00');
  return phone;
}

describe('Keep daily amount, the missed pages filling today', () => {
  it('[CARRY-2] [SESS-7] [SESS-6] [SESS-2] a missed day added to today: today is its pages alone; revised, yesterday is back and today is done', async () => {
    const phone = await missedWednesday();
    const { app, home } = await openHome(phone, '2026-11-05 09:00');
    expect(plain(home.catchUp())).toBe(`Missed yesterday · ${catchUpWhat(pagesRange(11, 15))}`);
    // Wednesday missed after two days done: the grace.
    await home.untilStreak(2, true);

    await home.tap('today-carry-over');
    await app.until(() => home.catchUp() == null, 'the missed pages to be added to today');
    await app.untilSynced();
    const session = await home.startSession();
    expect(session.pages()).toEqual(pagesRange(11, 15));
    await session.swipeThrough();
    expect(session.endCard()).toMatch(/Revision complete/);
    await session.back();
    await app.untilSynced();

    // Credited to Wednesday, not today (SESS-7); yet today is done, and it counts.
    expect(creditedTo(app, '2026-11-04')).toEqual(pagesRange(11, 15));
    expect(creditedTo(app, '2026-11-05')).toEqual([]);
    expect(home.done()).toBe('5 pages');
    // Done: no button on Home (HOME-16); the day's session is in Activity, on its day (HOME-4).
    expect(home.cta()).toBeNull();
    // Monday, Tuesday, Wednesday (back in its grace window) and today.
    await home.untilStreak(4);
    // Today's own pages (16–20) are tomorrow's, offered ahead.
    expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 16));
    await app.close();
  });

  it('[AHEAD-1] [AHEAD-2] today’s own pages, revised from Home’s “Tomorrow starts at”, count for tomorrow', async () => {
    const phone = await missedWednesday();
    const { app, home } = await openHome(phone, '2026-11-05 09:00');
    await home.tap('today-carry-over');
    await app.until(() => home.catchUp() == null, 'the missed pages to be added to today');
    await app.untilSynced();
    const session = await home.startSession();
    await session.swipeThrough();
    await session.back();
    await app.untilSynced();

    const ahead = await home.openAhead();
    expect(ahead.pages()).toEqual(pagesRange(16, 20));
    expect(ahead.canSwipeBack()).toBe(false);
    await ahead.swipeThrough();
    await ahead.back();
    await app.untilSynced();
    expect(creditedTo(app, '2026-11-06')).toEqual(pagesRange(16, 20));
    expect(home.done()).toBe('10 pages');
    await app.close();

    // Friday: its pages were revised ahead, so Friday is done already (AHEAD-2).
    const friday = await openHome(phone, '2026-11-06 09:00');
    expect(friday.home.done()).toBe('5 pages');
    expect(friday.home.catchUp()).toBeNull();
    await friday.app.close();
  });
});

// More missed pages than a day holds (Majd's production app, Dec 19 2026: "i missed a few days and clicked add to today
// and it says i have 30 to revise today but i have keep daily amount checked"). Plan from Monday Nov 2 2026, five a day
// over pages 1–40: Mon 1–5, Tue 6–10, Wed 11–15, Thu 16–20, Fri 21–25. Monday is done; Tuesday to Thursday are missed.
describe('Keep daily amount, more missed pages than a day holds', () => {
  async function missedThreeDays(): Promise<Phone> {
    setZone(ZONES.chicago);
    setNow('2026-11-02 08:00');
    const phone = new Phone();
    const app = await newAccount(phone, { memorized: pagesRange(1, 40), user: { dailyPageCapacity: 5 } });
    await app.close();
    await reviseToday(phone, '2026-11-02 20:00');
    return phone;
  }

  /** The day's session on Home: its pages, revised through; then whether the day reads as done. */
  async function reviseDay(phone: Phone, at: string, expected: number[]): Promise<OpenApp> {
    const { app, home } = await openHome(phone, at);
    // The leftovers waiting go on today once the server's data is in: today's carry (nothing is offered before it either,
    // so the catch-up line can't tell).
    const day = at.slice(0, 10);
    await app.until(() => app.app.user?.carryOver?.day === day, 'the waiting leftovers to go on today');
    await app.untilSynced();
    expect(home.catchUp()).toBeNull();
    const session = await home.startSession();
    expect(session.pages()).toEqual(expected);
    await session.swipeThrough();
    expect(session.endCard()).toMatch(/Revision complete/);
    await session.back();
    await app.untilSynced();
    expect(home.done()).toBe('5 pages');
    return app;
  }

  it('[CARRY-2] [SESS-7] three missed days added to today: each day keeps its five, the rest go on the next days, and every page is revised and credited to its day', async () => {
    const phone = await missedThreeDays();

    // Friday: the three days are offered; added, today is Tuesday's five alone, not all fifteen.
    const friday = await openHome(phone, '2026-11-06 09:00');
    expect(plain(friday.home.catchUp())).toBe(`Missed 3 days · ${catchUpWhat(pagesRange(6, 20))}`);
    await friday.home.tap('today-carry-over');
    await friday.app.until(() => friday.home.catchUp() == null, 'the missed pages to be added to today');
    await friday.app.untilSynced();
    await friday.app.close();
    await (await reviseDay(phone, '2026-11-06 10:00', pagesRange(6, 10))).close();

    // Saturday and Sunday: Wednesday's, then Thursday's, five a day.
    await (await reviseDay(phone, '2026-11-07 09:00', pagesRange(11, 15))).close();
    const sunday = await reviseDay(phone, '2026-11-08 09:00', pagesRange(16, 20));
    // Each caught-up page counts for the day it was missed (SESS-7), none for the days it was revised on.
    expect(creditedTo(sunday, '2026-11-03')).toEqual(pagesRange(6, 10));
    expect(creditedTo(sunday, '2026-11-04')).toEqual(pagesRange(11, 15));
    expect(creditedTo(sunday, '2026-11-05')).toEqual(pagesRange(16, 20));
    expect(creditedTo(sunday, '2026-11-06')).toEqual([]);
    expect(creditedTo(sunday, '2026-11-07')).toEqual([]);
    expect(creditedTo(sunday, '2026-11-08')).toEqual([]);
    // Friday, Saturday and Sunday are done.
    await new Home(sunday).untilStreak(3);
    await sunday.close();

    // Monday: nothing left over; the plan has slid back by the fifteen, so today is Friday's own five.
    const monday = await openHome(phone, '2026-11-09 09:00');
    expect(monday.home.catchUp()).toBeNull();
    const session = await monday.home.startSession();
    expect(session.pages()).toEqual(pagesRange(21, 25));
    await monday.app.close();
  });
});
