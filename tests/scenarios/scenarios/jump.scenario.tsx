// Jump to… on a juz plan (Juz a day). Jumping to an earlier juz than today's starts
// today there, and the session holds that juz's pages from its start.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange, saveCustomPlan } from '../harness/account';
import { flatText, Home, homeStack } from '../harness/screens';
import { aheadAt, plain, startsAt } from '../harness/words';
import { Phone, OpenApp } from '../harness/phone';
import type { User } from '../../../src/types';

// The whole Qur'an memorized, a juz a day from Wed 7 Oct 2026: Sun 4 Nov is Juz 29
// (pages 562–581), Tue 3 Nov is Juz 28 (542–561).
const MEMORIZED = pagesRange(1, 604);
const JUZ_PLAN: Partial<User> = {
  scheduleMode: 'juz',
  dailyJuzCount: 1,
  dailyPageCapacity: 20,
  scheduleAnchorDate: '2026-10-07T12:00:00',
};

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

async function account(): Promise<Phone> {
  setZone(ZONES.chicago);
  setNow('2026-10-07 20:00');
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: MEMORIZED, user: JUZ_PLAN });
  await app.close();
  return phone;
}

async function openHome(phone: Phone, at: string): Promise<{ app: OpenApp; home: Home }> {
  setNow(at);
  const app = await phone.open(homeStack);
  const home = new Home(app);
  await home.ready();
  return { app, home };
}

describe('Jump to… on a juz plan', () => {
  it('[JUMP-1] [JUMP-2] Juz 29 today: jumping back to Juz 28 starts today there, and the session holds Juz 28 from its start', async () => {
    const phone = await account();
    const { app, home } = await openHome(phone, '2026-11-04 12:00');
    expect(plain(home.title())).toMatch(startsAt(562));
    await home.jumpTo('jump-juz-28');
    expect(plain(home.title())).toMatch(startsAt(542));
    const session = await home.startSession();
    expect(session.pages()).toEqual(range(542, 561));
    await session.back();
    await app.close();
  });
});

describe('Jump to… with a carry-over into today', () => {
  it('[JUMP-3] Juz 28 left over (carried into Juz 29’s day), then Jump to Juz 28: today starts at Juz 28, and the carried pages are not left behind the start', async () => {
    const phone = await account();
    // Sun 1 Nov and Mon 2 Nov: Juz 26 and 27 are fully revised, so nothing from them is missed.
    for (const at of ['2026-11-01 21:00', '2026-11-02 21:00']) {
      const { app, home } = await openHome(phone, at);
      const session = await home.startSession();
      await session.swipeThrough(session.pages().length);
      await session.back();
      await app.untilSynced();
      await app.close();
    }
    // Tue 3 Nov: Juz 28 from 542, only four pages done; 546–561 are left.
    {
      const { app, home } = await openHome(phone, '2026-11-03 21:00');
      const session = await home.startSession();
      await session.swipeThrough(4);
      await session.back();
      await app.untilSynced();
      await app.close();
    }
    // Wed 4 Nov (Juz 29): the leftovers are offered and added, so they come first today.
    let { app, home } = await openHome(phone, '2026-11-04 09:00');
    expect(home.carryOver()).toBe('Add to today');
    await home.tap('today-carry-over');
    await app.untilSynced();
    await app.until(() => home.carryOver() == null, 'the offer to go');
    const before = home.title();
    expect(plain(before)).toMatch(startsAt(546));
    await home.jumpTo('jump-juz-28');
    // The start moves to Juz 28: 542, and the session holds Juz 28 from there.
    expect(plain(home.title())).toMatch(startsAt(542));
    const session = await home.startSession();
    expect(session.pages()).toEqual(range(542, 561));
    await session.back();
    await app.close();
  });
});

describe('Jump to… before the leftovers are taken', () => {
  it('[JUMP-3] Juz 28 left over, then Jump to Juz 28 before adding it: nothing is offered any more, and the session starts at Juz 28 with no leftovers in front', async () => {
    const phone = await account();
    // Sun 1 Nov and Mon 2 Nov: Juz 26 and 27 are fully revised.
    for (const at of ['2026-11-01 21:00', '2026-11-02 21:00']) {
      const { app, home } = await openHome(phone, at);
      const session = await home.startSession();
      await session.swipeThrough(session.pages().length);
      await session.back();
      await app.untilSynced();
      await app.close();
    }
    // Tue 3 Nov: Juz 28 from 542, only four pages done; 546–561 are left.
    {
      const { app, home } = await openHome(phone, '2026-11-03 21:00');
      const session = await home.startSession();
      await session.swipeThrough(4);
      await session.back();
      await app.untilSynced();
      await app.close();
    }
    // Wed 4 Nov (Juz 29): the leftovers are offered, and the user jumps before taking them.
    let { app, home } = await openHome(phone, '2026-11-04 09:00');
    expect(home.carryOver()).toBe('Add to today');
    await home.jumpTo('jump-juz-28');
    expect(plain(home.title())).toMatch(startsAt(542));
    expect(home.carryOver()).toBeNull();
    let session = await home.startSession();
    expect(session.pages()).toEqual(range(542, 561));
    await session.back();
    await app.untilSynced();
    await app.close();

    // Reopened later: the offer is still gone, and today still starts at Juz 28.
    ({ app, home } = await openHome(phone, '2026-11-04 15:00'));
    expect(home.carryOver()).toBeNull();
    expect(plain(home.title())).toMatch(startsAt(542));
    session = await home.startSession();
    expect(session.pages()).toEqual(range(542, 561));
    await session.back();
    await app.close();
  });
});

describe('Jump to… with pages revised ahead for today', () => {
  it('[JUMP-2] [JUMP-3] Juz 29’s first three pages were revised ahead on Tue; Jump to Juz 28 from Wed: the session holds Juz 28 from its start, and the ahead pages are not in front of it', async () => {
    const phone = await account();
    // Mon 2 Nov: Juz 27 fully revised.
    {
      const { app, home } = await openHome(phone, '2026-11-02 21:00');
      const session = await home.startSession();
      await session.swipeThrough(session.pages().length);
      await session.back();
      await app.untilSynced();
      await app.close();
    }
    // Tue 3 Nov: Juz 28 fully revised, then Wed’s first three pages revised ahead (credited to Wed).
    {
      const { app, home } = await openHome(phone, '2026-11-03 21:00');
      const session = await home.startSession();
      await session.swipeThrough(session.pages().length);
      await session.back();
      const ahead = await home.openAhead();
      // Wednesday's pages alone (Tuesday's are not behind them).
      expect(ahead.pages()).toEqual(range(562, 581));
      await ahead.swipeThrough(3);
      await ahead.back();
      await app.untilSynced();
      await app.close();
    }
    // Wed 4 Nov (Juz 29, from 562): jump back to Juz 28.
    const { app, home } = await openHome(phone, '2026-11-04 09:00');
    await home.jumpTo('jump-juz-28');
    expect(plain(home.title())).toMatch(startsAt(542));
    const session = await home.startSession();
    expect(session.pages()).toEqual(range(542, 561));
    await session.back();
    await app.close();
  });
});

// A user report, Dec 30 2026: Jump to Juz 19 gave Al-Furqan's last 5 pages, then Juz 21, and Jump to Juz 21 gave 3 pages, then
// Juz 18. The plan held those juz in two places, and the jump took the first one from today, however little of the juz it was.
describe('Jump to… on a custom plan that holds a juz in two places', () => {
  it('[JUMP-1] [JUMP-2] today starts where most of the juz is and stays in it, after the pages already revised, and the next day goes on from there', async () => {
    setZone(ZONES.chicago);
    setNow('2026-11-02 20:00');
    // Juz 28 (542–561) from its 6th page, then the end of Juz 27 with its first five, then Juz 29.
    const days = [range(547, 554), range(555, 561), range(537, 546), range(562, 571), range(572, 581)];
    const phone = new Phone();
    const first = await newAccount(phone, {
      memorized: pagesRange(537, 581),
      user: { dailyPageCapacity: 10, customPlan: { days, cycleStartDate: '2026-11-03', direction: 'forward' } },
    });
    await first.close();
    // Wed 4 Nov: 555–561. Two revised, then Jump to Juz 28.
    const { app, home } = await openHome(phone, '2026-11-04 12:00');
    const before = await home.startSession();
    expect(before.pages()).toEqual(range(555, 561));
    await before.swipeThrough(2);
    await before.back();
    await app.untilSynced();
    await home.jumpTo('jump-juz-28');
    // The toast names the page it starts on, not the juz's first (542, which is on another day).
    expect(plain(flatText(app.screen.getByTestId('undo-toast-bar')))).toContain('Today now starts at Al-Hashr, 3rd page');
    const session = await home.startSession();
    expect(session.pages()).toEqual([555, 556, ...range(547, 553)]);
    await session.swipeThrough(7);
    await session.back();
    await app.untilSynced();
    expect(home.title()).toMatch(/^Done/);
    expect(plain(home.ahead())).toMatch(aheadAt('Tomorrow', 554));
    // The sheet marks the same place as today's start, and no other.
    await home.openJump();
    const marked = app.screen.getAllByLabelText(/Today starts here/).map((row) => row.props.testID);
    expect(marked).toEqual(['jump-juz-28']);
    await app.close();
  });
});

describe('Jump to… on a plan made By Juz', () => {
  it('[JUMP-1] [SCHED-2] Jump to Juz 21 gives 402–421 and Juz 22 whole the day after; a page inside a juz gives the rest of it', async () => {
    setZone(ZONES.chicago);
    setNow('2026-11-01 20:00');
    const phone = new Phone();
    // Juz 19 to 22, a juz a day from today: 362, 382, 402, 422.
    const start = await newAccount(phone, { memorized: pagesRange(362, 441), user: { dailyPageCapacity: 10 } });
    const { buildJuzPlanFromStart } = start.mods.require<typeof import('../../../src/lib/planBuilder')>('src/lib/planBuilder');
    await saveCustomPlan(start, buildJuzPlanFromStart(start.app.pages.filter((p) => p.status === 'memorized')));
    await start.untilSynced();
    await start.close();

    const pagesOn = async (at: string, jump?: string) => {
      const { app, home } = await openHome(phone, at);
      if (jump?.startsWith('jump-surah-')) {
        await home.openJump();
        await home.tap('pill-surah');
        await home.tap(jump);
        await home.tap('jump-go');
        await app.untilSynced();
      } else if (jump) await home.jumpTo(jump);
      const title = plain(home.title());
      const session = await home.startSession();
      const pages = session.pages();
      await session.back();
      await app.untilSynced();
      await app.close();
      return { pages, title };
    };
    const jumped = await pagesOn('2026-11-02 20:00', 'jump-juz-21');
    expect(jumped.pages).toEqual(range(402, 421));
    expect(jumped.title).toMatch(startsAt(402));
    expect((await pagesOn('2026-11-03 20:00')).pages).toEqual(range(422, 441));
    expect((await pagesOn('2026-11-04 20:00')).pages).toEqual(range(362, 381));

    // Al-Qasas starts on 385, inside Juz 20.
    const inside = await pagesOn('2026-11-04 21:00', 'jump-surah-28');
    expect(inside.pages).toEqual(range(385, 401));
    expect((await pagesOn('2026-11-05 20:00')).pages).toEqual(range(402, 421));
  });
});
