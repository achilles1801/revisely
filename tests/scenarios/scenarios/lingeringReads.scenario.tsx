// A read asked for again soon costs no round trip (BEHAVIOUR.md SYNC-11). Firestore keeps only a memory cache here and
// lets go of a read's documents once it has answered, so every read was a round trip whose answer was put into the
// cache again: the same day each time it was opened, the same 90 days each time Activity came into view. Now a read's
// query stays listened to for two minutes: the same read again answers from the listener, which the server keeps
// current, so a change from another device is in the next answer, never missing from it. Against the real emulator.
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { deleteServerDoc, setServerDoc } from '../harness/serverDocs';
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
  const revised = async (day = DAY) => (await service.getActivityItemsForDay(day)).revisions.map((r) => `${r.id}:${r.pages.join(',')}`).sort();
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
  const memorized = async () => (await service.getActivityItemsForDay(DAY)).memorized.flatMap((m) => m.pages).sort((a, b) => a - b);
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
