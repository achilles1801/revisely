// A read asked for again soon costs no round trip (BEHAVIOUR.md SYNC-11). Firestore keeps only a memory cache here and
// lets go of a read's documents once it has answered, so every read was a round trip whose answer was put into the
// cache again: the same day each time it was opened, the same 90 days each time Activity came into view. Now a read's
// query stays listened to for two minutes: the same read again answers from the listener, which the server keeps
// current, so a change from another device is in the next answer, never missing from it. Against the real emulator.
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
  return { app, service, linger, revised, until };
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
