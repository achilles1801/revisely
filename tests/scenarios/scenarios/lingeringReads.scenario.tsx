// A read asked for again soon costs no round trip (BEHAVIOUR.md SYNC-11). Firestore keeps only a memory cache here and
// lets go of a read's documents once it has answered, so every read was a round trip whose answer was put into the
// cache again: the same day each time it was opened, the same 90 days each time Activity came into view. Now what a
// screen only shows keeps its query listened to for two minutes: the same read again answers from the listener.
//
// What must never happen, and did in the first version (Dec 20 to 30 2026, Dev and preview only): Firestore answers
// every read of a query from any listener open on an equal query, so the kept queries also answered reads a write is
// built from. A kept query is now listened to in a form of its own, equal to no other read. The tests below make the
// case happen every time (a write the listeners cannot have heard, then the read at once) and fail on the first
// version's kept queries. Against the real emulator.
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { deleteServerDoc, getServerDoc, setServerDoc, setServerDocsUnheard } from '../harness/serverDocs';
import { Phone } from '../harness/phone';

type Service = typeof import('../../../src/services/firestoreService');
type Linger = typeof import('../../../src/services/lingeringReads');

const DAY = '2026-12-18';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function account() {
  setZone(ZONES.chicago);
  setNow(`${DAY} 10:00`);
  const phone = new Phone('this phone');
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await app.untilSynced();
  const service = app.mods.require<Service>('src/services/firestoreService');
  const linger = app.mods.require<Linger>('src/services/lingeringReads');
  linger.dropLingeringReads();
  linger.setLingerForTests();
  // As the day's screen reads it: shown only, so its queries are kept.
  const revised = async (day = DAY) => (await service.getActivityItemsForDay(day, undefined, true)).revisions.map((r) => `${r.id}:${r.pages.join(',')}`).sort();
  /** Read again until the answer is `want` (the listener hears of a change a moment after the server has it). */
  const until = async (want: string[], what: string) => {
    const deadline = Date.now() + 20_000;
    let got = await revised();
    while (JSON.stringify(got) !== JSON.stringify(want) && Date.now() < deadline) {
      await sleep(50);
      got = await revised();
    }
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`timed out waiting for ${what}: ${JSON.stringify(got)}`);
  };
  return { app, phone, service, linger, revised, until };
}

it('[SYNC-11] the same read again listens to nothing new, and its answer has what another device added, changed and deleted', async () => {
  const { app, linger, revised, until } = await account();
  const item = (pages: number[]) => ({ day: DAY, countsFor: DAY, pages, skipped: [], assigned: pages, minutes: null, occurredAt: 1 });
  await setServerDoc(`users/${app.uid}/revisions/first`, item([1, 2]));

  // The first read of the day: each of its queries is listened to.
  expect(await revised()).toEqual(['first:1,2']);
  const listened = linger.lingerCounts.listened;
  expect(listened).toBeGreaterThanOrEqual(4);
  expect(linger.lingeringReads()).toBe(listened);
  expect(linger.lingerCounts.again).toBe(0);

  // The same read, five times: the same answer, and not one more query listened to.
  for (let i = 0; i < 5; i++) expect(await revised()).toEqual(['first:1,2']);
  expect(linger.lingerCounts.listened).toBe(listened);
  expect(linger.lingerCounts.again).toBeGreaterThanOrEqual(20);

  // Another device adds an item, changes one and deletes one: each is in the answer of a read that listens to nothing new.
  await setServerDoc(`users/${app.uid}/revisions/second`, item([3]));
  await until(['first:1,2', 'second:3'], 'the other device’s item');
  await setServerDoc(`users/${app.uid}/revisions/first`, item([1, 2, 4]));
  await until(['first:1,2,4', 'second:3'], 'the other device’s change');
  await deleteServerDoc(`users/${app.uid}/revisions/second`);
  await until(['first:1,2,4'], 'the other device’s delete');
  expect(linger.lingerCounts.listened).toBe(listened);

  // Another day is its own read, with its own queries.
  expect(await revised('2026-12-17')).toEqual([]);
  expect(linger.lingerCounts.listened).toBeGreaterThan(listened);
  await app.close();
});

it('[SYNC-11] a query is let go when its time is up, when the account’s listeners are paused, and past the most kept at once', async () => {
  const { app, service, linger, revised } = await account();

  // Its time up (two minutes after the answer; 400 ms here): nothing stays listened to, and the next read listens again.
  linger.setLingerForTests(400);
  await revised();
  const each = linger.lingeringReads();
  expect(each).toBeGreaterThanOrEqual(4);
  await sleep(1500);
  expect(linger.lingeringReads()).toBe(0);
  await revised();
  expect(linger.lingeringReads()).toBe(each);
  expect(linger.lingerCounts.listened).toBe(each * 2);

  // The account's listeners paused (a reset, a delete: nothing of it is listened to): let go, and a read listens to nothing.
  linger.setLingerForTests();
  await revised();
  expect(linger.lingeringReads()).toBe(each);
  const resume = service.pauseAccountListeners(app.uid);
  expect(linger.lingeringReads()).toBe(0);
  expect(await revised()).toEqual([]);
  expect(linger.lingeringReads()).toBe(0);
  resume();
  await revised();
  expect(linger.lingeringReads()).toBe(each);

  // Many days opened: never more than the most kept at once, the days read longest ago let go first.
  for (let d = 1; d <= 9; d++) await revised(`2026-11-0${d}`);
  expect(linger.lingeringReads()).toBeLessThanOrEqual(linger.LINGER_MAX);
  const before = linger.lingerCounts.listened;
  await revised('2026-11-09');
  expect(linger.lingerCounts.listened).toBe(before);
  linger.dropLingeringReads();
  expect(linger.lingeringReads()).toBe(0);
  await app.close();
});

it('[SYNC-11] a write that goes straight to the server (a transaction, a function) is in the very next read', async () => {
  const { app, service, linger } = await account();
  const memorized = async () => (await service.getActivityItemsForDay(DAY, undefined, true)).memorized.flatMap((m) => m.pages).sort((a, b) => a - b);
  // The day is read, and its queries stay listened to.
  expect(await memorized()).toEqual([]);
  expect(linger.lingeringReads()).toBeGreaterThanOrEqual(4);

  // Pages marked memorized: a transaction on the server, which the phone's listeners hear of a moment later. Twenty
  // times over, the read right after each has it (the listeners' copy would be behind: the streak stayed a day short).
  for (let page = 30; page < 50; page++) {
    await service.addMemorizationPages(DAY, [page], Date.now(), app.uid);
    // Nothing is kept past a transaction (against this emulator the listeners often hear in time; on CI they did not).
    expect(linger.lingeringReads()).toBe(0);
    expect(await memorized()).toContain(page);
  }
  expect(await memorized()).toEqual(Array.from({ length: 20 }, (_, i) => 30 + i));
  // And the day lingers again from that read on.
  expect(linger.lingeringReads()).toBeGreaterThanOrEqual(4);
  await app.close();
});

// A write built from an answer that misses another device's change is worse than a screen a moment behind. So only
// what a screen shows is read from kept queries; what a write is built from asks the server each time, as before:
// the account's memorized entries (deleting or editing one takes pages off by what the others hold), a day's items for
// the + sheet, Home's history (the session's pages, the carry-over), today's memorizing and its year (the streak).
it('[SYNC-11] a read a write is built from asks the server each time: nothing kept, and a second device’s change is in it at once', async () => {
  const { app, service, linger, revised } = await account();
  // The day's screen has read the day: its queries are kept.
  await revised();
  const kept = linger.lingeringReads();
  expect(kept).toBeGreaterThanOrEqual(4);
  const before = { ...linger.lingerCounts };

  for (let n = 1; n <= 5; n++) {
    // A second device memorizes a page that day and revises one: on the server now.
    await setServerDoc(`users/${app.uid}/memorizations/other-${n}`, { day: DAY, pages: [100 + n], minutes: null });
    await setServerDoc(`users/${app.uid}/revisions/other-${n}`, { day: DAY, countsFor: DAY, pages: [200 + n], skipped: [], assigned: [200 + n], minutes: null, occurredAt: n });
    // Read at once, with no wait for any listener: each has it.
    const [entries, day, range, year] = await Promise.all([
      service.getMemorizationItems(app.uid),
      service.getActivityItemsForDay(DAY),
      service.getActivityItemsBetween('2026-11-01', DAY),
      service.getMemorizationsBetween('2026-01-01', DAY, app.uid, true),
    ]);
    expect(entries.flatMap((m) => m.pages)).toContain(100 + n);
    expect(day.memorized.flatMap((m) => m.pages)).toContain(100 + n);
    expect(day.revisions.flatMap((r) => r.pages)).toContain(200 + n);
    expect(range.revisions.flatMap((r) => r.pages)).toContain(200 + n);
    expect(range.memorized.flatMap((m) => m.pages)).toContain(100 + n);
    expect(year.flatMap((m) => m.pages)).toContain(100 + n);
  }
  // None of those reads listened to anything, or answered from what is kept.
  expect(linger.lingerCounts).toEqual(before);
  expect(linger.lingeringReads()).toBe(kept);
  await app.close();
});

// Firestore answers a read from any listener open on an equal query, with no request to the server (checked in the SDK
// we ship, @firebase/firestore 4.12.0, `eventManagerListen`; found by another session after the first version reached
// Dev, Dec 30 2026). So a query kept open for a screen would also answer the reads a write is built from, however they
// are routed: replacing a day's revision items read exactly the day's kept query. A kept query is therefore listened to
// in a form of its own (KEPT_LIMIT), which nothing else reads.
describe('no other read is ever answered from a kept query', () => {
  type Fs = typeof import('firebase/firestore');
  type Q = import('firebase/firestore').Query;

  /** Every display read that keeps its queries, as the screens make them: the day, the range, the day's log, the older revisions. */
  async function keepEverything(service: Service, uid: string) {
    await service.getActivityItemsForDay(DAY, undefined, true);
    await service.getActivityItemsBetween('2026-09-01', DAY, undefined, true, undefined, true);
    await service.getActivityItemsBetween('2026-09-01', DAY, undefined, false, undefined, true);
    await service.getJournalEntry(DAY);
    await service.getRevisionItemsBefore(DAY, uid);
  }

  /** The reads a write is built from, or that are not a screen's own: each as the app calls it. */
  const others = (service: Service, uid: string): [string, () => Promise<unknown>][] => [
    ['replaceRevisionItems (a day’s revision items rewritten)', () => service.replaceRevisionItems(DAY, [], uid)],
    ['deleteJournalEntry (a day’s log deleted)', () => service.deleteJournalEntry(DAY)],
    ['getActivityItemsForDay (the + sheet: what the user adds to)', () => service.getActivityItemsForDay(DAY)],
    ['getMemorizationItemsForDay (today’s memorizing)', () => service.getMemorizationItemsForDay(DAY, uid)],
    ['getMemorizationItems (deleting or editing an entry)', () => service.getMemorizationItems(uid)],
    ['removeMemorizationPages (pages taken off)', () => service.removeMemorizationPages([999], uid)],
    ['getActivityItemsBetween (Home’s history: the session’s pages, the carry-over)', () => service.getActivityItemsBetween('2026-09-01', DAY)],
    ['getActivityItemsBetween from the server', () => service.getActivityItemsBetween('2026-09-01', DAY, undefined, true)],
    ['getMemorizingSessionsBetween (today’s memorizing, the streak)', () => service.getMemorizingSessionsBetween(DAY, DAY, uid, true)],
    ['getMemorizationsBetween (the streak’s year)', () => service.getMemorizationsBetween('2026-01-01', DAY, uid, true)],
    ['getMemorizationsBefore', () => service.getMemorizationsBefore(DAY, 50, uid)],
    ['getManualRevisionItems', () => service.getManualRevisionItems(uid)],
    ['getReadingSessionsForDay', () => service.getReadingSessionsForDay(DAY)],
    ['getReadingSessions', () => service.getReadingSessions(500, undefined, true)],
    ['getJournalEntries', () => service.getJournalEntries(400, undefined, true)],
    ['createMissingPages (the launch’s self-heal)', () => service.createMissingPages(uid)],
    ['pagesExistOnServer', () => service.pagesExistOnServer(uid)],
    ['listRecordingDocs', () => service.listRecordingDocs(uid)],
  ];

  it('[SYNC-11] with every kept query open, each read a write is built from asks with a query equal to none of them', async () => {
    const { app, service, linger } = await account();
    const fs = app.mods.require<Fs>('firebase/firestore');
    await keepEverything(service, app.uid);
    const kept = linger.lingeringQueries();
    // The day's four, the range's three, the day's log, the older revisions.
    expect(kept.length).toBeGreaterThanOrEqual(9);

    const asked: Q[] = [];

    // What each read asks Firestore, seen where the app calls it.
    const real = { getDocs: fs.getDocs, getDocsFromServer: fs.getDocsFromServer };
    jest.spyOn(fs, 'getDocs').mockImplementation(((q: Q) => (asked.push(q), real.getDocs(q))) as never);
    jest.spyOn(fs, 'getDocsFromServer').mockImplementation(((q: Q) => (asked.push(q), real.getDocsFromServer(q))) as never);
    try {
      for (const [name, read] of others(service, app.uid)) {
        asked.length = 0;
        // The kept queries are open as this read is made (a transaction among these reads lets them go: opened again).
        if (linger.lingeringReads() < kept.length) await keepEverything(service, app.uid);
        const open = linger.lingeringQueries();
        asked.length = 0;
        await read();
        const mine = asked.slice();
        expect([name, mine.length > 0]).toEqual([name, true]);
        for (const q of mine) {
          const shared = open.find((k) => fs.queryEqual(k, q));
          // A read equal to an open query is answered from its listener, not by the server.
          expect([name, shared ? 'answered from a kept query' : 'asks the server']).toEqual([name, 'asks the server']);
        }
      }
    } finally {
      jest.restoreAllMocks();
    }
    await app.close();
  });

  it('[SYNC-11] a kept query holds the same documents as the plain one, and a query with a limit of its own is never kept', async () => {
    const { app, service, linger } = await account();
    const fs = app.mods.require<Fs>('firebase/firestore');
    for (let n = 1; n <= 3; n++) {
      await setServerDoc(`users/${app.uid}/revisions/item-${n}`, { day: DAY, countsFor: DAY, pages: [n], skipped: [], assigned: [n], minutes: null, occurredAt: n });
    }
    const ids = (items: { revisions: { id: string }[] }) => items.revisions.map((r) => r.id).sort();
    expect(ids(await service.getActivityItemsForDay(DAY, undefined, true))).toEqual(ids(await service.getActivityItemsForDay(DAY)));
    expect(ids(await service.getActivityItemsForDay(DAY, undefined, true))).toEqual(['item-1', 'item-2', 'item-3']);

    // Every kept query carries the mark, and is equal to no plain query of the same documents.
    const db = fs.getFirestore();
    const plain = fs.query(fs.collection(db, 'users', app.uid, 'revisions'), fs.where('day', '==', DAY));
    expect(linger.lingeringQueries().some((k) => fs.queryEqual(k, plain))).toBe(false);
    expect(linger.lingeringQueries().some((k) => fs.queryEqual(k, fs.query(plain, fs.limit(linger.KEPT_LIMIT))))).toBe(true);
    expect(linger.keptForm(plain)).not.toBeNull();

    // A query with a limit of its own would have it replaced: read as it is, nothing kept.
    const limited = fs.query(plain, fs.limit(2));
    expect(linger.keptForm(limited)).toBeNull();
    const before = linger.lingeringReads();
    expect((await linger.readLingering(limited)).size).toBe(2);
    expect(linger.lingeringReads()).toBe(before);
    await app.close();
  });
});

// Firestore answers a read whose very query is listened to from that listener, whatever the read asked for. So with the
// day's screen open, the reads above could answer from what is kept, a moment behind (CI, Dec 30 2026: page 203 was on
// the server and not in the answer). Here the listeners can't have heard: the write is made while the phone stands still.
it('[SYNC-11] with the same query kept for a screen, a read a write is built from still has what the server got a moment ago', async () => {
  const { app, service, linger, revised } = await account();
  const uid = app.uid;
  const item = (page: number, day = DAY) => ({ day, countsFor: DAY, pages: [page], skipped: [], assigned: [page], minutes: null, occurredAt: page });
  await revised();
  await service.getActivityItemsBetween('2026-11-01', DAY, undefined, false, undefined, true);
  await service.getJournalEntry(DAY);
  const kept = linger.lingeringReads();
  expect(kept).toBeGreaterThanOrEqual(8);
  const before = { ...linger.lingerCounts };

  for (let n = 1; n <= 3; n++) {
    setServerDocsUnheard({
      [`users/${uid}/revisions/day-${n}`]: item(200 + n),
      [`users/${uid}/revisions/ahead-${n}`]: item(300 + n, '2026-12-17'),
      [`users/${uid}/memorizations/day-${n}`]: { day: DAY, pages: [100 + n], minutes: null },
    });
    const [day, range] = await Promise.all([service.getActivityItemsForDay(DAY), service.getActivityItemsBetween('2026-11-01', DAY)]);
    expect(day.revisions.flatMap((r) => r.pages)).toContain(200 + n);
    expect(day.doneAhead.flatMap((r) => r.pages)).toContain(300 + n);
    expect(day.memorized.flatMap((m) => m.pages)).toContain(100 + n);
    expect(range.revisions.flatMap((r) => r.pages)).toContain(200 + n);
    expect(range.memorized.flatMap((m) => m.pages)).toContain(100 + n);
  }
  // The screen's queries are kept as they were, and nothing more is.
  expect(linger.lingerCounts).toEqual(before);
  expect(linger.lingeringReads()).toBe(kept);

  // A day's log deleted here: a note another device has just added to it goes too, not left behind with no day.
  setServerDocsUnheard({ [`users/${uid}/journal/${DAY}/entries/theirs`]: { uid, day: DAY, text: 'added there', kind: 'note' } });
  await service.deleteJournalEntry(DAY);
  expect(await getServerDoc(`users/${uid}/journal/${DAY}/entries/theirs`)).toBeNull();

  // A day's revision items written again: one another device has just added, and that isn't among them, goes.
  setServerDocsUnheard({ [`users/${uid}/revisions/theirs`]: item(400) });
  await service.replaceRevisionItems(DAY, []);
  expect(await getServerDoc(`users/${uid}/revisions/theirs`)).toBeNull();
  await app.close();
});

// Each read on its own, so each is seen to fail by itself on the first version's kept queries (the plain ones): the
// screens' queries are open, another device's write reaches the server while this phone stands still
// (setServerDocsUnheard: its listeners can't have heard), and the read is made in the same tick.
describe('each read a write is built from, with the screens’ queries kept and a write no listener has heard', () => {
  const FROM = '2026-09-01';
  const item = (page: number, day = DAY) => ({ day, countsFor: DAY, pages: [page], skipped: [], assigned: [page], minutes: null, occurredAt: page });
  type Ctx = { service: Service; uid: string };
  /** What the screens keep: the day's four queries, Activity's range (as the tab and as the Juz sheet ask it), the day's log. */
  async function keepScreens({ service }: Ctx) {
    await service.getActivityItemsForDay(DAY, undefined, true);
    await service.getActivityItemsBetween(FROM, DAY, undefined, true, undefined, true);
    await service.getJournalEntry(DAY);
  }
  const pagesOf = (list: { pages: number[] }[]) => list.flatMap((x) => x.pages);

  const reads: [string, (ctx: Ctx) => Promise<void>][] = [
    [
      'replaceRevisionItems (the outbox, after each session): an item another device has just added to the day goes with the rest',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/revisions/theirs`]: item(400) });
        await service.replaceRevisionItems(DAY, [], uid);
        expect(await getServerDoc(`users/${uid}/revisions/theirs`)).toBeNull();
      },
    ],
    [
      'deleteJournalEntry: a note another device has just added to the day is deleted with it, not left with no day',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/journal/${DAY}/entries/theirs`]: { uid, day: DAY, text: 'added there', kind: 'note' } });
        await service.deleteJournalEntry(DAY);
        expect(await getServerDoc(`users/${uid}/journal/${DAY}/entries/theirs`)).toBeNull();
      },
    ],
    [
      'getActivityItemsForDay (the + sheet, adding a note): the day’s revised, done-ahead and memorized items',
      async ({ service, uid }) => {
        setServerDocsUnheard({
          [`users/${uid}/revisions/day`]: item(201),
          [`users/${uid}/revisions/ahead`]: item(301, '2026-12-17'),
          [`users/${uid}/memorizations/day`]: { day: DAY, pages: [101], minutes: null },
        });
        const day = await service.getActivityItemsForDay(DAY);
        expect(pagesOf(day.revisions)).toContain(201);
        expect(pagesOf(day.doneAhead)).toContain(301);
        expect(pagesOf(day.memorized)).toContain(101);
      },
    ],
    [
      'getMemorizationItemsForDay (today’s memorizing)',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/memorizations/day`]: { day: DAY, pages: [102], minutes: null } });
        expect(pagesOf(await service.getMemorizationItemsForDay(DAY, uid))).toContain(102);
      },
    ],
    [
      'getActivityItemsBetween (Home’s history: the session’s pages, the carry-over), over the very dates Activity keeps',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/revisions/day`]: item(203), [`users/${uid}/memorizations/day`]: { day: DAY, pages: [103], minutes: null } });
        const range = await service.getActivityItemsBetween(FROM, DAY);
        expect(pagesOf(range.revisions)).toContain(203);
        expect(pagesOf(range.memorized)).toContain(103);
      },
    ],
    [
      'getActivityItemsBetween from the server, over the very dates Activity keeps',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/revisions/day`]: item(204) });
        expect(pagesOf((await service.getActivityItemsBetween(FROM, DAY, undefined, true)).revisions)).toContain(204);
      },
    ],
    [
      'getMemorizationsBetween (the streak’s year), over the very dates Activity keeps',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/memorizations/day`]: { day: DAY, pages: [105], minutes: null } });
        expect(pagesOf(await service.getMemorizationsBetween(FROM, DAY, uid, true))).toContain(105);
      },
    ],
  ];

  it.each(reads)('[SYNC-11] %s', async (_name, read) => {
    const { app, service, linger } = await account();
    const ctx = { service, uid: app.uid };
    await keepScreens(ctx);
    expect(linger.lingeringReads()).toBeGreaterThanOrEqual(8);
    await read(ctx);
    await app.close();
  });

  it('[SYNC-11] the screen’s own kept read is the one that may be a moment behind: it has the write once its listener has heard', async () => {
    const { app, service } = await account();
    const ctx = { service, uid: app.uid };
    await keepScreens(ctx);
    setServerDocsUnheard({ [`users/${app.uid}/revisions/day`]: item(206) });
    const shown = async () => pagesOf((await service.getActivityItemsForDay(DAY, undefined, true)).revisions);
    const deadline = Date.now() + 20_000;
    let got = await shown();
    while (!got.includes(206) && Date.now() < deadline) {
      await sleep(25);
      got = await shown();
    }
    expect(got).toContain(206);
    await app.close();
  });
});

describe('what is kept is let go when the app leaves or comes back, and offline', () => {
  it('[SYNC-11] the app sent to the background or brought back: nothing stays kept, and the next read listens again', async () => {
    const { app, linger, revised } = await account();
    const appState = app.mods.require<{ AppState: { __emit(state: string): void } }>('react-native').AppState;
    await revised();
    const each = linger.lingeringReads();
    expect(each).toBeGreaterThanOrEqual(4);
    appState.__emit('background');
    expect(linger.lingeringReads()).toBe(0);
    appState.__emit('active');
    await revised();
    expect(linger.lingeringReads()).toBe(each);
    appState.__emit('active');
    expect(linger.lingeringReads()).toBe(0);
    await app.close();
  });

  it('[SYNC-11] with no connection a read from the server fails, kept or not, and a plain read answers from what the phone holds', async () => {
    const { app, phone, service, linger } = await account();
    await setServerDoc(`users/${app.uid}/revisions/held`, { day: DAY, countsFor: DAY, pages: [7], skipped: [], assigned: [7], minutes: null, occurredAt: 1 });
    // The day's screen and the tab's range are kept: their documents are in the phone's memory.
    expect((await service.getActivityItemsForDay(DAY, undefined, true)).revisions.map((r) => r.id)).toEqual(['held']);
    await service.getActivityItemsBetween('2026-09-01', DAY, undefined, true, undefined, true);
    expect(linger.lingeringReads()).toBeGreaterThanOrEqual(7);

    await phone.goOffline();
    // From the server (ACT-36: never Firestore's memory): refused, the kept read and the plain one alike.
    await expect(service.getActivityItemsBetween('2026-09-01', DAY, undefined, true, undefined, true)).rejects.toThrow();
    await expect(service.getActivityItemsBetween('2026-09-01', DAY, undefined, true)).rejects.toThrow();
    // A plain read, as before: from what the phone holds, which now has the kept day in it.
    expect((await service.getActivityItemsForDay(DAY)).revisions.map((r) => r.id)).toEqual(['held']);
    expect((await service.getActivityItemsForDay(DAY, undefined, true)).revisions.map((r) => r.id)).toEqual(['held']);
    await phone.goOnline();
    await app.close();
  });
});
