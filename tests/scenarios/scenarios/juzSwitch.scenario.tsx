// An account from before moves to the mushaf's own ajzaʼ (BEHAVIOUR.md, SCHED-2; Majd, Dec 31 2026: "yes the automatic juz a day
// should use real juz too"): once, with today as it was; and the staff's undo of it. In Revisely Dev only until its switch is
// turned on (lib/release/juzDaysSwitch).

import { putJuzDaysBack } from '../harness/admin';
import { newAccount, pagesRange } from '../harness/account';
import { setNow, setZone, ZONES } from '../harness/clock';
import { type Booted, type OpenApp, Phone } from '../harness/phone';
import { Home, readerStack } from '../harness/screens';
import { deleteServerFields, getServerDoc } from '../harness/serverDocs';

// Al-'Ankabut (396–404) crosses from Juz 20 to Juz 21 at page 402: as they were grouped before, two days, 396–404 and 405–427.
const MEMORIZED = pagesRange(396, 427);
const FROM_TOMORROW = 'From tomorrow, each day starts and ends with its juz.';

/** The app with the move turned on, as Revisely Dev has it. */
const moving = (mods: Booted) => {
  mods.require<typeof import('../../../src/lib/release/juzDaysSwitch')>('src/lib/release/juzDaysSwitch').setJuzDaysSwitchForTests(true);
  return readerStack(mods);
};

/** An account from before (no mark), set up on Monday, Jan 4 2027 at 08:00 in London. */
async function fromBefore(phone: Phone): Promise<{ uid: string; anchor: string }> {
  setZone(ZONES.london);
  setNow('2027-01-04 08:00');
  const app = await newAccount(phone, { memorized: MEMORIZED, user: { scheduleMode: 'juz', dailyJuzCount: 1 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await deleteServerFields(`users/${uid}`, ['juzDays']);
  return { uid, anchor: (await getServerDoc(`users/${uid}`))!.scheduleAnchorDate as string };
}

const mark = async (uid: string) => (await getServerDoc(`users/${uid}`))!.juzDays;
const note = (app: OpenApp): string | null => {
  const el = app.screen.queryByTestId('today-note');
  return el ? String(el.props.children) : null;
};

async function openAt(phone: Phone, at: string, screen = moving): Promise<{ app: OpenApp; home: Home }> {
  setNow(at);
  const app = await phone.open(screen);
  const home = new Home(app);
  await home.ready();
  return { app, home };
}

/** Home left to itself long enough to have moved the account, had it been going to. */
async function leftAlone(app: OpenApp): Promise<void> {
  await app.untilSynced();
  await app.settle(1500);
}

async function sessionPages(app: OpenApp, home: Home): Promise<number[]> {
  const session = await home.startSession();
  const pages = session.pages();
  await session.back();
  await app.untilSynced();
  return pages;
}

it('[SCHED-2] today and its progress stay as they were, Home says what changes, and from tomorrow each day is its juz', async () => {
  const phone = new Phone();
  const { uid, anchor } = await fromBefore(phone);

  // The store app, its switch off: three pages revised, and nothing moves.
  let { app, home } = await openAt(phone, '2027-01-04 09:00', readerStack);
  const session = await home.startSession();
  await session.swipeThrough(3);
  await session.back();
  await leftAlone(app);
  expect(await mark(uid)).toBeUndefined();
  expect(home.ring()).toBe('3 of 9 pages');
  const before = { ring: home.ring(), title: home.title(), detail: home.detail() };
  await app.close();

  ({ app, home } = await openAt(phone, '2027-01-04 10:00'));
  await app.until(() => note(app) != null, 'Home to say what changes');
  expect(note(app)).toBe(FROM_TOMORROW);
  expect({ ring: home.ring(), title: home.title(), detail: home.detail() }).toEqual(before);
  expect(await sessionPages(app, home)).toEqual(pagesRange(396, 404));
  expect(await mark(uid)).toEqual({ by: 'mushaf', since: '2027-01-04', before: { anchor, shift: 0 } });
  // The rest of today, revised after the move: today is done as it would have been.
  const rest = await home.startSession();
  await rest.swipeThrough(6);
  await rest.back();
  await app.untilSynced();
  await app.until(() => home.done() != null, 'today to be done');
  expect(home.done()).toBe('9 pages');
  await app.close();

  // Juz 21 whole: 402 to 404 come a second time, once.
  const days: number[][] = [];
  for (const day of ['05', '06', '07', '08']) {
    ({ app, home } = await openAt(phone, `2027-01-${day} 09:00`));
    expect(note(app)).toBeNull();
    const s = await home.startSession();
    days.push(s.pages());
    await s.swipeThrough(s.pages().length);
    await s.back();
    await app.untilSynced();
    await app.close();
  }
  expect(days).toEqual([pagesRange(402, 421), pagesRange(422, 427), pagesRange(396, 401), pagesRange(402, 421)]);
  // Once: the days after wrote nothing of it.
  expect(await mark(uid)).toEqual({ by: 'mushaf', since: '2027-01-04', before: { anchor, shift: 0 } });
});

it('[SCHED-2] two phones at the same moment move it once', async () => {
  const a = new Phone('phone A');
  const { uid, anchor } = await fromBefore(a);
  setNow('2027-01-04 09:00');
  const b = new Phone('phone B');
  const other = await b.open();
  await other.signIn(a.email!);
  const app = await a.open();
  await app.untilLoaded();
  type Moves = { moveToMushafJuz: () => Promise<string> };
  const move = (on: OpenApp) => (on.app as unknown as Moves).moveToMushafJuz();
  // Both have the server's answer first ("notYet" writes nothing).
  const both = await Promise.all(
    [app, other].map(async (on) => {
      for (;;) {
        const said = await move(on);
        if (said !== 'notYet') return said;
        await on.idle(50);
      }
    }),
  );
  expect(both).toEqual(['moved', 'moved']);
  const saved = (await getServerDoc(`users/${uid}`))!;
  // Moved twice, `before` would be the first move's start.
  expect(saved.juzDays).toEqual({ by: 'mushaf', since: '2027-01-04', before: { anchor, shift: 0 } });
  expect((saved.carryOver as { pages: number[] }).pages).toEqual(pagesRange(396, 404));
  await app.close();
  await other.close();
});

it('[SCHED-2] it waits while missed pages are on offer, a week at most', async () => {
  const phone = new Phone();
  const { uid } = await fromBefore(phone);
  // Monday's pages never revised: Home offers them, from Tuesday.
  for (const day of ['05', '08', '11']) {
    const { app, home } = await openAt(phone, `2027-01-${day} 09:00`);
    await app.until(() => home.catchUp() != null, 'the missed pages to be offered');
    await leftAlone(app);
    expect(home.catchUp()).not.toBeNull();
    expect(await mark(uid)).toBeUndefined();
    await app.close();
  }
  const { app } = await openAt(phone, '2027-01-12 09:00');
  await app.until(() => note(app) != null, 'the move, a week after it first waited');
  expect(await mark(uid)).toMatchObject({ by: 'mushaf', since: '2027-01-12' });
  await app.close();
});

it('[SCHED-2] offline it waits and leaves nothing to send; online again, it moves', async () => {
  const phone = new Phone();
  const { uid } = await fromBefore(phone);
  // The phone's copy of the account, from before.
  let { app } = await openAt(phone, '2027-01-04 09:00', readerStack);
  await leftAlone(app);
  await app.close();
  await phone.goOffline();
  ({ app } = await openAt(phone, '2027-01-04 10:00'));
  await app.settle(1500);
  expect(app.app.pendingChanges).toBe(0);
  expect(note(app)).toBeNull();
  await phone.goOnline();
  await app.until(() => note(app) != null, 'the move, once online', 60_000);
  expect(await mark(uid)).toMatchObject({ since: '2027-01-04' });
  await app.close();
});

it('[SCHED-2] put back by the staff’s script in one write: today as it is, the days as before, and never moved again', async () => {
  const phone = new Phone();
  const { uid, anchor } = await fromBefore(phone);
  let { app, home } = await openAt(phone, '2027-01-04 09:00');
  await app.until(() => note(app) != null, 'the move');
  await app.close();

  expect(putJuzDaysBack(uid, '2027-01-04', ZONES.london)).toMatchObject({ done: true });
  expect(await getServerDoc(`users/${uid}`)).toMatchObject({ juzDays: null, scheduleAnchorDate: anchor, scheduleShiftPages: 0 });
  // A second run finds nothing to do.
  expect(putJuzDaysBack(uid, '2027-01-04', ZONES.london)).toEqual({ done: false, why: 'It was put back already.' });

  const days: number[][] = [];
  for (const day of ['04', '05', '06']) {
    ({ app, home } = await openAt(phone, `2027-01-${day} 11:00`));
    await app.until(() => app.app.user?.juzDays === null, 'the phone to have it put back');
    await leftAlone(app);
    expect(note(app)).toBeNull();
    const s = await home.startSession();
    days.push(s.pages());
    await s.swipeThrough(s.pages().length);
    await s.back();
    await app.untilSynced();
    await app.close();
  }
  expect(days).toEqual([pagesRange(396, 404), pagesRange(405, 427), pagesRange(396, 404)]);
  expect(await mark(uid)).toBeNull();
});
