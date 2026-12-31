// Majd, Dec 13 2026, Revisely Dev: "i finished today's revision (10 pages) which ended on first page of jinn ... and i
// revised ahead one extra page (page 2 of jinn) meaning tmr my revision should start at muzammil and just be 9 pages but
// as u can see it doesn't." Three minutes before, he had marked ayahs of page 285 (Al-Isra) memorized. The automatic plan
// reads a window over the memorized pages in order, so a page memorized before today's place moved every day back a page:
// the day he had finished began on the day before's last page, and tomorrow on a page he had revised that evening (SCHED-5).

import { newAccount, pagesRange } from '../harness/account';
import { setNow, setZone, ZONES } from '../harness/clock';
import { Home, homeStack } from '../harness/screens';
import { aheadAt, plain } from '../harness/words';
import { Phone } from '../harness/phone';
import type { UserPage } from '../../../src/types';

it('[SCHED-5] [AHEAD-1] a page memorized after today’s revision and one revised ahead: tomorrow still starts after the page revised ahead', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  // Pages 1–8 and Juz 30, five a day from the 2nd: on the 4th, 584–588; on the 5th, 589–593.
  const first = await newAccount(phone, { memorized: [...pagesRange(1, 8), ...pagesRange(582, 604)], user: { dailyPageCapacity: 5 } });
  await first.close();

  setNow('2026-11-04 20:00');
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  expect(session.pages()).toEqual(pagesRange(584, 588));
  await session.swipeThrough(5);
  // One page of tomorrow's, revised ahead.
  await session.keepGoing();
  expect(session.pages()).toEqual(pagesRange(589, 593));
  await session.swipeThrough(1);
  await session.back();
  await app.untilSynced();
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 590));

  // Then a page before today's place is marked memorized, as the Memorized sheet and Mark save it.
  const page300 = app.app.pages.find((p) => p.pageNumber === 300) as UserPage;
  await app.act(async () => {
    await app.app.updatePages([{ ...page300, status: 'memorized', dateMemorized: new Date().toISOString() }], [300]);
  });
  await app.untilSynced();
  await app.until(() => app.app.pages.some((p) => p.pageNumber === 300 && p.status === 'memorized'), 'page 300 memorized');
  await app.idle(1000);
  // Tomorrow still starts after the page revised ahead, not on today's last page.
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 590));
  await app.close();

  // Tomorrow's session: its own pages, from 589, the one revised ahead already done.
  setNow('2026-11-05 20:00');
  const next = await phone.open(homeStack);
  const nextHome = new Home(next);
  await nextHome.ready();
  const tomorrow = await nextHome.startSession();
  expect(tomorrow.pages()).toEqual(pagesRange(589, 593));
  await next.close();
});

// Found Dec 30 2026: juz a day counts its days from the first juz with memorized pages, so the first page memorized of
// another juz turned today into a different juz, a finished day into an unfinished one.
it('[SCHED-5] [SCHED-2] juz a day: a page of a new juz memorized after today’s juz is done leaves today done and tomorrow the next juz', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  // Juz 28, 29 and 30, a juz a day from the 3rd: on the 4th Juz 29 (562–581), on the 5th Juz 30 (582–604).
  const first = await newAccount(phone, {
    memorized: pagesRange(542, 604),
    user: { scheduleMode: 'juz', dailyJuzCount: 1, dailyPageCapacity: 20, scheduleAnchorDate: '2026-11-03T12:00:00' },
  });
  await first.close();

  setNow('2026-11-04 20:00');
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  expect(session.pages()).toEqual(pagesRange(562, 581));
  await session.swipeThrough(20);
  await session.back();
  await app.untilSynced();
  expect(home.title()).toMatch(/^Done/);
  expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 582));

  // Two pages of two new juz, one after the other, as the Memorized sheet and Mark save them.
  for (const n of [300, 200]) {
    const page = app.app.pages.find((p) => p.pageNumber === n) as UserPage;
    await app.act(async () => {
      await app.app.updatePages([{ ...page, status: 'memorized', dateMemorized: new Date().toISOString() }], [n]);
    });
    await app.untilSynced();
    await app.until(() => app.app.pages.some((p) => p.pageNumber === n && p.status === 'memorized'), `page ${n} memorized`);
    await app.idle(1000);
    expect(home.title()).toMatch(/^Done/);
    expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 582));
  }
  await app.close();

  // Tomorrow is Juz 30, and the new juz come round after it.
  for (const [at, pages] of [['2026-11-05 20:00', pagesRange(582, 604)], ['2026-11-06 20:00', [200]], ['2026-11-07 20:00', [300]]] as const) {
    setNow(at);
    const next = await phone.open(homeStack);
    const nextHome = new Home(next);
    await nextHome.ready();
    const theirs = await nextHome.startSession();
    expect(theirs.pages()).toEqual(pages);
    await theirs.back();
    await next.close();
  }
});
