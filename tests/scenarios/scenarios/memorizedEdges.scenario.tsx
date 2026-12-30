// Majd, Dec 13 2026: "are there other edge cases we're missing tho when it comes to revising and marking things as
// memorized". After #1420 (a page memorized before today's place moved every day back a page): unmarking, several pages at
// once, and a page that lands between today and days already revised ahead (SCHED-5, AHEAD-4).

import { newAccount, pagesRange } from '../harness/account';
import { setNow, setZone, ZONES } from '../harness/clock';
import { Home, homeStack } from '../harness/screens';
import { aheadAt, plain } from '../harness/words';
import { Phone, type OpenApp } from '../harness/phone';
import type { UserPage } from '../../../src/types';

/** Marks pages memorized (or not), as the Memorized sheet and Mark save them: through the app's page save. */
async function mark(app: OpenApp, pages: number[], status: 'memorized' | 'not_memorized'): Promise<void> {
  const updated = pages.map((n) => ({ ...(app.app.pages.find((p) => p.pageNumber === n) as UserPage), status, dateMemorized: status === 'memorized' ? new Date().toISOString() : null }));
  await app.act(async () => {
    await app.app.updatePages(updated as UserPage[], pages);
  });
  await app.untilSynced();
  await app.until(() => pages.every((n) => app.app.pages.find((p) => p.pageNumber === n)?.status === status), 'the pages saved');
  await app.idle(800);
}

/** Five a day from Nov 2; on Nov 4, today's five revised in a session, and `ahead` pages of the days after with Keep going. */
async function revisedToday(memorized: number[], ahead: number): Promise<{ app: OpenApp; home: Home; phone: Phone; today: number[] }> {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized, user: { dailyPageCapacity: 5 } });
  await first.close();
  setNow('2026-11-04 20:00');
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const today = session.pages();
  await session.swipeThrough(today.length);
  let left = ahead;
  while (left > 0) {
    await session.keepGoing();
    const n = Math.min(left, session.pages().length);
    await session.swipeThrough(n);
    left -= n;
  }
  await session.back();
  await app.untilSynced();
  return { app, home, phone, today };
}

it('[SCHED-5] unmarking a page before today’s place, and marking several at once: today and tomorrow keep their pages', async () => {
  // 1–8 and Juz 30: on Nov 4, 584–588; tomorrow 589–593.
  const { app, home, today } = await revisedToday([...pagesRange(1, 8), ...pagesRange(582, 604)], 0);
  expect(today).toEqual(pagesRange(584, 588));
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 589));
  await mark(app, [3], 'not_memorized');
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 589));
  expect(home.title()).toMatch(/^Done/);
  await mark(app, pagesRange(300, 304), 'memorized');
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 589));
  expect(home.title()).toMatch(/^Done/);
  await app.close();
});

// Before Dec 13 2026 today took tomorrow's first page and went back to Continue: the plan's start alone can't keep a day whose
// own pages changed. Today keeps its pages by a carry-over for the day, and tomorrow its start.
it('[SCHED-5] unmarking today’s first page, done today: today stays done and tomorrow starts where it did', async () => {
  const { app, home } = await revisedToday([...pagesRange(1, 8), ...pagesRange(582, 604)], 0);
  await mark(app, [584], 'not_memorized');
  expect(home.title()).toMatch(/^Done/);
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 589));
  await app.close();
});

it('[SCHED-5] a page memorized among today’s pages, done today: today stays done, tomorrow starts where it did, and no page revised today comes again', async () => {
  // 1–8, 582–586, 588–604: on Nov 4, 584 585 586 588 589; tomorrow from 590.
  const { app, home, phone, today } = await revisedToday([...pagesRange(1, 8), ...pagesRange(582, 586), ...pagesRange(588, 604)], 0);
  expect(today).toEqual([584, 585, 586, 588, 589]);
  await mark(app, [587], 'memorized');
  expect(home.title()).toMatch(/^Done/);
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 590));
  await app.close();
  // The next day: its own pages, none of today's again.
  setNow('2026-11-05 20:00');
  const next = await phone.open(homeStack);
  const nextHome = new Home(next);
  await nextHome.ready();
  const session = await nextHome.startSession();
  expect(session.pages()).toEqual(pagesRange(590, 594));
  await next.close();
});

// A user report, Dec 30 2026: part-way through the day, the surahs between today's pages were marked memorized one after the
// other. Today rightly kept its pages, but the second mark let go of tomorrow's start, so pages revised today came again.
it('[SCHED-5] surahs between today’s pages memorized one after the other, the day part done: today keeps its pages, and tomorrow starts after them', async () => {
  // 1–8, 582–584, 595–604: on Nov 4, 584 595 596 597 598; tomorrow from 599.
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: [...pagesRange(1, 8), ...pagesRange(582, 584), ...pagesRange(595, 604)], user: { dailyPageCapacity: 5 } });
  await first.close();
  setNow('2026-11-04 20:00');
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const today = session.pages();
  expect(today).toEqual([584, ...pagesRange(595, 598)]);
  await session.swipeThrough(2);
  await session.back();
  await app.untilSynced();

  await mark(app, pagesRange(585, 589), 'memorized');
  await mark(app, pagesRange(590, 594), 'memorized');

  // The rest of today's own pages, and the day is done.
  const rest = await home.startSession();
  expect(rest.pages()).toEqual(today);
  await rest.swipeThrough(3);
  await rest.back();
  await app.untilSynced();
  expect(home.title()).toMatch(/^Done/);
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 599));
  await app.close();

  // The next day: its own pages, none of today's again.
  setNow('2026-11-05 20:00');
  const next = await phone.open(homeStack);
  const nextHome = new Home(next);
  await nextHome.ready();
  const tomorrow = await nextHome.startSession();
  expect(tomorrow.pages()).toEqual(pagesRange(599, 603));
  await next.close();
});

it('[SCHED-5] [AHEAD-4] a page memorized between today and a day revised ahead: only the new page is left that day, and no page revised ahead comes again', async () => {
  // 1–8, 582–590, 595–604: on Nov 4, 584–588; Nov 5, 589 590 595 596 597 (revised ahead); Nov 6 from 598.
  const { app, home, phone, today } = await revisedToday([...pagesRange(1, 8), ...pagesRange(582, 590), ...pagesRange(595, 604)], 5);
  expect(today).toEqual(pagesRange(584, 588));
  expect(plain(home.ahead())).toMatch(aheadAt('Fri', 598));
  // 592 memorized: it lands in Nov 5, already revised ahead, and 597 moves on to Nov 6.
  await mark(app, [592], 'memorized');
  expect(home.title()).toMatch(/^Done/);
  // The new page is tomorrow's, in its turn; the rest of tomorrow stays done.
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 592));
  await app.close();

  setNow('2026-11-05 20:00');
  const next = await phone.open(homeStack);
  const nextHome = new Home(next);
  await nextHome.ready();
  const session = await nextHome.startSession();
  expect(session.current()).toBe(592);
  await session.swipeThrough(1);
  await session.back();
  await next.untilSynced();
  expect(nextHome.title()).toMatch(/^Done/);
  // 597, revised ahead on the 4th, isn't asked for again on the 6th.
  expect(plain(nextHome.ahead())).toMatch(aheadAt('Tomorrow', 598));
  await next.close();
});
