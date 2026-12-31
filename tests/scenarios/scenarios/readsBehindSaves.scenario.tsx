// A read a save is built from asks the server itself (BEHAVIOUR.md SYNC-12).
//
// Firestore answers every read of a query from any listener open on an equal query, with no request to the server:
// `getDocs` and `getDocsFromServer` alike (@firebase/firestore 4.12.0, `eventManagerListen`: an existing entry for the
// query starts no new request and hands over its view). A listener hears of another device's write a moment after the
// server has it. So a save that first reads what is there (a day's revision items rewritten, a day's log deleted) must
// never read a query that something keeps listened to: it would work from a list a moment old, and leave behind, or
// take off, what another device has just written.
//
// It happened: Dec 20 to 30 2026 (#1519, Dev and preview only, never production) the day's screen kept its queries
// listened to for speed, and those were the very queries these saves read. Found by reading the SDK after one CI
// failure; taken out in #1530. These tests are what would have caught it. Against the real emulator, the real app.
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { getServerDoc, setServerDoc, setServerDocsUnheard } from '../harness/serverDocs';
import { Phone, type Booted } from '../harness/phone';

type Service = typeof import('../../../src/services/firestoreService');
type Fs = typeof import('firebase/firestore');
type Q = import('firebase/firestore').Query;

const DAY = '2026-12-18';
const FROM = '2026-09-01';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const item = (page: number, day = DAY) => ({ day, countsFor: DAY, pages: [page], skipped: [], assigned: [page], minutes: null, occurredAt: page });
const pagesOf = (list: { pages: number[] }[]) => list.flatMap((x) => x.pages);

/** The app open on an account that exists, with every listener it opens from launch on seen (its target, while open). */
async function running() {
  setZone(ZONES.chicago);
  setNow(`${DAY} 10:00`);
  const phone = new Phone('this phone');
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  const listening: unknown[] = [];
  const app = await phone.open((mods: Booted) => {
    const fs = mods.require<Record<string, (...args: unknown[]) => () => void>>('firebase/firestore');
    const real = fs.onSnapshot;
    jest.spyOn(fs, 'onSnapshot').mockImplementation((target: unknown, ...rest: unknown[]) => {
      listening.push(target);
      const off = real(target, ...rest);
      return () => {
        const i = listening.indexOf(target);
        if (i >= 0) listening.splice(i, 1);
        off();
      };
    });
    return null;
  });
  await app.untilLoaded();
  const service = app.mods.require<Service>('src/services/firestoreService');
  const fs = app.mods.require<Fs>('firebase/firestore');
  /** The queries listened to now (a document's listener is not a query's). */
  const queries = () => listening.filter((t): t is Q => (t as { type?: string }).type === 'query' || (t as { type?: string }).type === 'collection');
  return { app, uid, service, fs, listening, queries };
}

/** The reads a save is built from, each as the app makes it. */
const readsBehindSaves = (service: Service, uid: string): [string, () => Promise<unknown>][] => [
  ['replaceRevisionItems (the outbox, after each session: the day’s items rewritten)', () => service.replaceRevisionItems(DAY, [], uid)],
  ['deleteJournalEntry (a day’s log deleted)', () => service.deleteJournalEntry(DAY)],
  ['getActivityItemsForDay (the + sheet and a note’s tags: what the user adds to)', () => service.getActivityItemsForDay(DAY)],
  ['getMemorizationItemsForDay (today’s memorizing)', () => service.getMemorizationItemsForDay(DAY, uid)],
  ['getMemorizationItems (deleting or editing a memorized entry takes pages off by what the others hold)', () => service.getMemorizationItems(uid)],
  ['removeMemorizationPages (pages taken off every entry)', () => service.removeMemorizationPages([999], uid)],
  ['getActivityItemsBetween (Home’s history: the session’s pages, the carry-over)', () => service.getActivityItemsBetween(FROM, DAY)],
  ['getActivityItemsBetween from the server (Activity’s range)', () => service.getActivityItemsBetween(FROM, DAY, undefined, true)],
  ['getMemorizingSessionsBetween (today’s memorizing, the streak)', () => service.getMemorizingSessionsBetween(DAY, DAY, uid, true)],
  ['getMemorizationsBetween (the streak’s year)', () => service.getMemorizationsBetween('2026-01-01', DAY, uid, true)],
  ['getMemorizationsBefore', () => service.getMemorizationsBefore(DAY, 50, uid)],
  ['getManualRevisionItems', () => service.getManualRevisionItems(uid)],
  ['getReadingSessionsForDay (the pages offered when marking memorized)', () => service.getReadingSessionsForDay(DAY)],
  ['createMissingPages (the launch’s self-heal, SYNC-8)', () => service.createMissingPages(uid)],
  ['pagesExistOnServer', () => service.pagesExistOnServer(uid)],
  ['listRecordingDocs (the recordings’ backup)', () => service.listRecordingDocs(uid)],
];

/** Each read's name with whether a listener open now is on one of its queries (it would be answered from it). */
async function answeredFromAListener(ctx: Awaited<ReturnType<typeof running>>): Promise<string[]> {
  const { service, uid, fs, queries } = ctx;
  const asked: Q[] = [];
  const real = { getDocs: fs.getDocs, getDocsFromServer: fs.getDocsFromServer };
  const a = jest.spyOn(fs, 'getDocs').mockImplementation(((q: Q) => (asked.push(q), real.getDocs(q))) as never);
  const b = jest.spyOn(fs, 'getDocsFromServer').mockImplementation(((q: Q) => (asked.push(q), real.getDocsFromServer(q))) as never);
  const shared: string[] = [];
  try {
    for (const [name, read] of readsBehindSaves(service, uid)) {
      asked.length = 0;
      const open = queries();
      await read();
      // Each of them does read a query (a save changed to read none would drop out of this check unseen).
      expect([name, asked.length > 0]).toEqual([name, true]);
      if (asked.some((q) => open.some((k) => fs.queryEqual(k, q)))) shared.push(name);
    }
  } finally {
    a.mockRestore();
    b.mockRestore();
  }
  return shared;
}

it('[SYNC-12] with the app running, no read a save is built from is on a query the app keeps listened to', async () => {
  const ctx = await running();
  // The app listens, as always: the account's pages and its sessions at least.
  expect(ctx.queries().length).toBeGreaterThanOrEqual(2);
  expect(await answeredFromAListener(ctx)).toEqual([]);
  await ctx.app.close();
});

it('[SYNC-12] the check sees it when something does listen to such a query: a day’s revision items kept open, as #1519 kept them', async () => {
  const ctx = await running();
  const { fs, uid } = ctx;
  const db = fs.getFirestore();
  // What the day's screen kept listened to in #1519: the day's revision items and its memorized entries.
  const stop = [
    fs.onSnapshot(fs.query(fs.collection(db, 'users', uid, 'revisions'), fs.where('day', '==', DAY)), () => undefined),
    fs.onSnapshot(fs.query(fs.collection(db, 'users', uid, 'memorizations'), fs.where('day', '==', DAY)), () => undefined),
  ];
  const shared = await answeredFromAListener(ctx);
  stop.forEach((s) => s());
  expect(shared).toEqual([
    'replaceRevisionItems (the outbox, after each session: the day’s items rewritten)',
    'getActivityItemsForDay (the + sheet and a note’s tags: what the user adds to)',
    'getMemorizationItemsForDay (today’s memorizing)',
  ]);
  await ctx.app.close();
});

// What each save does with another device's write that reached the server a moment ago. setServerDocsUnheard writes
// from another process while this one stands still: no listener of this phone can have heard, and the read is made in
// the same tick. (Written by the session that found the fault, commit fbf3ba61e.)
describe('a write the phone has not heard of is in the read a save is built from', () => {
  const saves: [string, (ctx: { service: Service; uid: string }) => Promise<void>][] = [
    [
      'a day’s revision items rewritten: an item another device has just added to the day goes with the rest',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/revisions/theirs`]: item(400) });
        await service.replaceRevisionItems(DAY, [], uid);
        expect(await getServerDoc(`users/${uid}/revisions/theirs`)).toBeNull();
      },
    ],
    [
      'a day’s log deleted: a note another device has just added to it is deleted with it, not left with no day',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/journal/${DAY}/entries/theirs`]: { uid, day: DAY, text: 'added there', kind: 'note' } });
        await service.deleteJournalEntry(DAY);
        expect(await getServerDoc(`users/${uid}/journal/${DAY}/entries/theirs`)).toBeNull();
      },
    ],
    [
      'the + sheet’s day: its revised, done-ahead and memorized items',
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
      'the memorized entries behind deleting or editing one',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/memorizations/theirs`]: { day: '2026-12-10', pages: [150], minutes: null } });
        expect(pagesOf(await service.getMemorizationItems(uid))).toContain(150);
      },
    ],
    [
      'Home’s history (the session’s pages, the carry-over)',
      async ({ service, uid }) => {
        setServerDocsUnheard({ [`users/${uid}/revisions/day`]: item(203) });
        expect(pagesOf((await service.getActivityItemsBetween(FROM, DAY)).revisions)).toContain(203);
      },
    ],
  ];

  it.each(saves)('[SYNC-12] %s', async (_name, save) => {
    const ctx = await running();
    await save(ctx);
    await ctx.app.close();
  });

  it('[SYNC-12] why the rule: with a listener open on the day’s items, the same save works from the listener’s list and leaves the item behind', async () => {
    const ctx = await running();
    const { fs, uid, service } = ctx;
    const db = fs.getFirestore();
    await setServerDoc(`users/${uid}/revisions/mine`, item(7));
    // A listener on the very query the save reads, heard and in step with the server.
    let heard = 0;
    const stop = fs.onSnapshot(fs.query(fs.collection(db, 'users', uid, 'revisions'), fs.where('day', '==', DAY)), { includeMetadataChanges: true }, (snap) => {
      if (!snap.metadata.fromCache && snap.docs.some((d) => d.id === 'mine')) heard++;
    });
    const deadline = Date.now() + 20_000;
    while (heard === 0 && Date.now() < deadline) await sleep(25);
    expect(heard).toBeGreaterThan(0);

    setServerDocsUnheard({ [`users/${uid}/revisions/theirs`]: item(400) });
    await service.replaceRevisionItems(DAY, [], uid);
    stop();
    // Firestore answered the save's read from the listener: "mine" was deleted, "theirs" was never seen.
    expect(await getServerDoc(`users/${uid}/revisions/mine`)).toBeNull();
    expect(await getServerDoc(`users/${uid}/revisions/theirs`)).not.toBeNull();
    await ctx.app.close();
  });
});
