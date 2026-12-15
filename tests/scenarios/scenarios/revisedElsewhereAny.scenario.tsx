// Revised elsewhere, independent of the schedule (ACT-5, ACT-15; Majd, Nov 23 2026: "yes revised elsewhere should still
// count as revised days but i think it should be independent of the schedule and what a user needs to revise that day").
// Any memorized pages can be logged. Extra ones never move the schedule or "N of 20"; a scheduled one ticks off.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { ActivityDayView, Home, homeStack } from '../harness/screens';
import { OpenApp, Phone } from '../harness/phone';
import { AddToDay, goBack } from '../harness/addToDay';

// 5 pages a day from 1–20 memorized: Mon 1–5, Tue 6–10.
const TUESDAY = '2026-11-03';

async function open(): Promise<{ app: OpenApp; home: Home; add: AddToDay }> {
  setZone(ZONES.london);
  setNow('2026-11-02 08:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await first.untilSynced();
  await first.close();
  setNow(`${TUESDAY} 21:00`);
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  await new ActivityDayView(app).open(TUESDAY);
  return { app, home, add: new AddToDay(app) };
}

/**
 * The + → Revised elsewhere (ACT-33's picker) → a juz or part of it → Add. Juz 1's four parts are pages 1–5, 6–10, 11–16 and
 * 17–21, its halves 1–10 and 11–21. Returns what the foot said Add would do to the day.
 */
async function log(app: OpenApp, add: AddToDay, juz: number, part: 'whole' | 'first' | 'second' | number): Promise<string> {
  await add.open();
  await add.choose('revised');
  await app.idle(400);
  await add.pickElsewhere(juz, part);
  const said = add.summaryDetail();
  await add.add('revised');
  await app.untilSynced();
  await app.idle(400);
  return said;
}

/** The + → Revised elsewhere → a pick, and what the foot says Add would do, without adding. */
async function wouldDo(app: OpenApp, add: AddToDay, juz: number, part: 'whole' | 'first' | 'second' | number): Promise<string> {
  await add.open();
  await add.choose('revised');
  await app.idle(400);
  await add.pickElsewhere(juz, part);
  return add.summaryDetail();
}

async function loggedPages(app: OpenApp): Promise<number[]> {
  const svc = app.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
  const items = await app.act(() => svc.getActivityItemsForDay(TUESDAY));
  return items.revisions.filter((r) => r.countsFor === TUESDAY).flatMap((r) => r.pages).sort((a, b) => a - b);
}

describe('Revised elsewhere, independent of the schedule', () => {
  it('[ACT-5] [ACT-15] any memorized pages can be logged, and pages off the schedule never move it or count toward it', async () => {
    const { app, home, add } = await open();
    await goBack(app);
    const before = { today: home.today(), title: home.title(), detail: home.detail() };
    await new ActivityDayView(app).open(TUESDAY);

    // Juz 1's third part, 11–16: off today's plan, so today stays 0 of its 5.
    expect(await log(app, add, 1, 2)).toBe('6 pages · today stays 0 of 5');
    expect(await loggedPages(app)).toEqual(pagesRange(11, 16));

    // The day still asks for all its own pages: today's five, chosen, would make it 5 of 5.
    expect(await wouldDo(app, add, 1, 1)).toBe('5 pages · today becomes 5 of 5');
    await app.close();
    expect(before.title).not.toMatch(/Done/);

    // Home, from a fresh launch: the same day, the same pages, nothing counted toward them.
    const again = await app.phone.open(homeStack);
    const homeAgain = new Home(again);
    await homeAgain.ready();
    await again.idle(400);
    expect({ today: homeAgain.today(), title: homeAgain.title(), detail: homeAgain.detail() }).toEqual(before);
    await again.close();
  });

  it('[ACT-15] a page on the day’s schedule logged through other pages ticks off and is not asked for again', async () => {
    const { app, add } = await open();
    // Juz 1's first half, 1–10: today's 6–10 among them, ticked off.
    expect(await log(app, add, 1, 'first')).toBe('10 pages · today becomes 5 of 5');
    expect(await loggedPages(app)).toEqual(pagesRange(1, 10));
    // Not asked for again: the whole juz now takes only the ten not logged, and today stays done.
    expect(await wouldDo(app, add, 1, 'whole')).toBe('10 pages · today stays 5 of 5');
    await app.close();
  });
});
