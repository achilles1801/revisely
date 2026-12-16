import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OutboxOp } from '../../offline/ops';
import { noteResetAdopted, resetAdoptedForTests } from '../../offline/reset';
import { addCounted, addTimedPages, bankRevising, flushTime, forgetRevising, resetRevisingForTests, revisionOpen, revisionOpened, saveHeldReadings, timerDiscarded, timerEnded } from '../revising';

const UID = 'u1';
const DAY = '2026-11-25';
const S = 1000;
const M = 60 * S;

let sent: OutboxOp[] = [];
/** The day's minutes as the account has them: null until something of it is marked. */
let has: number | null = null;
const queue = async (op: OutboxOp) => {
  sent.push(op);
  if (op.kind === 'session.time' && has != null && has < op.atLeast) has += op.minutes;
};
const flush = (day = DAY) => flushTime(UID, day, (d) => (d === DAY ? has : null), queue);
const timer = (id: string, secs: number, date = DAY) => ({
  id,
  session: { date, startedAt: 1, endedAt: 2, durationSeconds: secs, mode: 'stopwatch' as const, targetSeconds: null, pages: [], pagesVisited: [] },
});
/** The app closed and opened again: what is on the phone is all there is. */
const restart = () => resetRevisingForTests();

beforeEach(async () => {
  await AsyncStorage.clear();
  resetAdoptedForTests();
  restart();
  sent = [];
  has = 0;
});

describe('the time revised today (SESS-10)', () => {
  it('nothing counted, nothing is written: no minute for a page marked', async () => {
    expect(await flush()).toBe(true);
    expect(sent).toEqual([]);
  });

  it('twenty pages of half a minute, saved one by one, are ten minutes', async () => {
    for (let p = 1; p <= 20; p++) {
      await addCounted(UID, DAY, 30 * S, false);
      await addTimedPages(UID, DAY, [p], false);
      await flush();
    }
    expect(has).toBe(10);
    expect(sent.flatMap((o) => (o.kind === 'session.time' ? o.pages : []))).toEqual(Array.from({ length: 20 }, (_, k) => k + 1));
  });

  it('twenty openings of 20 seconds, the app closed between, are seven minutes and not none or twenty', async () => {
    for (let k = 0; k < 20; k++) {
      await addCounted(UID, DAY, 20 * S, false);
      await flush();
      restart();
    }
    expect(has).toBe(7);
  });

  it('waits while nothing of the day is marked, and goes with the first mark', async () => {
    has = null;
    await addCounted(UID, DAY, 4 * M, false);
    expect(await flush()).toBe(false);
    expect(sent).toEqual([]);
    has = 0;
    await flush();
    expect(sent).toEqual([{ kind: 'session.time', id: DAY, minutes: 4, atLeast: 4, pages: [] }]);
  });

  it('says what the day will have, with what another phone or an earlier opening gave', async () => {
    has = 12;
    await addCounted(UID, DAY, 5 * M, false);
    await flush();
    expect(sent).toEqual([{ kind: 'session.time', id: DAY, minutes: 5, atLeast: 17, pages: [] }]);
    expect(has).toBe(17);
  });

  it('the app closed between writing a stretch down and queueing it: the same change, once, whichever side it closed on', async () => {
    await addCounted(UID, DAY, 5 * M, false);
    // Closed before it reached the outbox.
    await expect(flushTime(UID, DAY, () => has, async () => Promise.reject(new Error('closed')))).rejects.toThrow('closed');
    restart();
    await flush();
    expect(has).toBe(5);
    // Queued, and closed before that was written down.
    await addCounted(UID, DAY, 3 * M, false);
    await expect(
      flushTime(UID, DAY, () => has, async (op) => {
        await queue(op);
        throw new Error('closed');
      }),
    ).rejects.toThrow('closed');
    restart();
    await flush();
    expect(has).toBe(8);
    expect(new Set(sent.map((o) => JSON.stringify(o))).size).toBe(2);
  });

  it('two flushes at once never send a stretch twice', async () => {
    await addCounted(UID, DAY, 6 * M, false);
    await Promise.all([flush(), flush(), flush()]);
    expect(has).toBe(6);
    expect(sent).toHaveLength(1);
  });

  it('the next day starts from nothing, and another account has its own', async () => {
    has = null;
    await addCounted(UID, '2026-11-24', 8 * M, false);
    has = 0;
    await addCounted(UID, DAY, 2 * M, false);
    await addCounted('u2', DAY, 30 * M, false);
    await flush();
    expect(has).toBe(2);
  });

  it('what the phone kept is broken: it starts again, and nothing is thrown', async () => {
    await AsyncStorage.setItem(`@revisely_revising_time:v1:${UID}`, '{"day":3');
    await addCounted(UID, DAY, 2 * M, false);
    await flush();
    expect(has).toBe(2);
  });
});

describe('an account whose data is no longer there', () => {
  const KEY = `@revisely_revising_time:v1:${UID}`;
  const held = async () => {
    has = null;
    await addCounted(UID, DAY, 8 * M, false);
    await timerEnded(UID, DAY, timer('t', 12 * 60), []);
  };
  /** Everything there is to send, as the next start would. */
  const all = async () => {
    has = 0;
    await flush();
    await saveHeldReadings(UID, () => true, queue);
    return sent;
  };

  it('forgotten (deleted, reset, a scenario loaded): nothing of it is on the phone, and nothing of it is sent', async () => {
    await held();
    await forgetRevising(UID);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    expect(await all()).toEqual([]);
    restart();
    expect(await all()).toEqual([]);
  });

  it('a change still being written down when it is forgotten doesn’t bring it back', async () => {
    void addCounted(UID, DAY, 8 * M, false);
    void timerEnded(UID, DAY, timer('t', 12 * 60), []);
    await forgetRevising(UID);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    expect(await all()).toEqual([]);
  });

  it.each([[null, 'never reset before'], [1_700_000_000_000, 'reset before']] as [number | null, string][])('reset on another phone (mark %s, %s): what was counted before it goes, its timers too', async (before) => {
    noteResetAdopted(UID, before);
    await held();
    restart();
    noteResetAdopted(UID, 1_800_000_000_000);
    expect(await all()).toEqual([]);
    expect(await AsyncStorage.getItem(KEY)).toBeNull();
    // What is counted after it is the new data's.
    await addCounted(UID, DAY, 2 * M, false);
    await flush();
    expect(has).toBe(2);
  });

  it('while the app is open, too', async () => {
    noteResetAdopted(UID, null);
    await held();
    noteResetAdopted(UID, 1_800_000_000_000);
    expect(await all()).toEqual([]);
  });

  it('counted before the app had heard the account’s mark: it goes if it is from before it, and stays if it is from after', async () => {
    await held();
    restart();
    noteResetAdopted(UID, Date.now() + 1000);
    expect(await all()).toEqual([]);
    resetAdoptedForTests();
    await held();
    restart();
    noteResetAdopted(UID, Date.now() - 60_000);
    expect((await all()).map((o) => o.kind)).toEqual(['session.time']);
  });

  it('no reset, and the same mark at each start: nothing is lost', async () => {
    for (const mark of [null, 1_700_000_000_000]) {
      sent = [];
      await AsyncStorage.clear();
      restart();
      resetAdoptedForTests();
      noteResetAdopted(UID, mark);
      await held();
      restart();
      noteResetAdopted(UID, mark);
      expect((await all()).map((o) => o.kind)).toEqual(['session.time']);
      expect(has).toBe(20);
    }
  });
});

describe('the timer (SESS-11)', () => {
  it('its number replaces the clock’s for that stretch, and its pages are its own', async () => {
    await addCounted(UID, DAY, 3 * M, false);
    // Eight minutes on the clock while a timer of six ran (it was paused for two).
    await addCounted(UID, DAY, 8 * M, true);
    await addTimedPages(UID, DAY, [582, 583, 584], true);
    await timerEnded(UID, DAY, timer('t', 6 * 60), [582, 583]);
    await addCounted(UID, DAY, M, false);
    await flush();
    expect(has).toBe(10);
    // The timer goes with the time as its row in the day (ACT-64): its six minutes, all of them added.
    expect(sent).toEqual([
      { kind: 'session.time', id: DAY, minutes: 10, atLeast: 10, pages: [582, 583], timed: [{ id: 't', from: 2 - 6 * M, to: 2, minutes: 6, added: 6 }] },
    ]);
  });

  it('discarded, what the clock counted under it stays, with its pages', async () => {
    await addCounted(UID, DAY, 8 * M, true);
    await addTimedPages(UID, DAY, [582], true);
    await timerDiscarded(UID, DAY);
    await flush();
    expect(sent).toEqual([{ kind: 'session.time', id: DAY, minutes: 8, atLeast: 8, pages: [582] }]);
  });

  it('one ended, the next discarded: what was under the first isn’t given back', async () => {
    await addCounted(UID, DAY, 8 * M, true);
    await timerEnded(UID, DAY, timer('a', 6 * 60), [582]);
    await addCounted(UID, DAY, 2 * M, true);
    await timerDiscarded(UID, DAY);
    await flush();
    expect(has).toBe(8);
  });

  it('time isn’t counted by itself: the timer alone is the day’s', async () => {
    await timerEnded(UID, DAY, timer('t', 12 * 60), [582]);
    await flush();
    expect(has).toBe(12);
  });

  it('ended before a page is marked, it waits for the mark, and is no reading then', async () => {
    has = null;
    await timerEnded(UID, DAY, timer('t', 12 * 60), []);
    expect(await flush()).toBe(false);
    restart();
    has = 0;
    await flush();
    expect(has).toBe(12);
    await saveHeldReadings(UID, () => true, queue);
    expect(sent.map((o) => o.kind)).toEqual(['session.time']);
  });

  it('left with nothing marked, it is the reading it would have been, once, and its time isn’t the session’s later', async () => {
    has = null;
    await timerEnded(UID, DAY, timer('t', 12 * 60), []);
    await addCounted(UID, DAY, M, false);
    await saveHeldReadings(UID, (d) => d === DAY, queue);
    await saveHeldReadings(UID, (d) => d === DAY, queue);
    has = 0;
    await flush();
    expect(sent.map((o) => o.kind)).toEqual(['reading.add', 'session.time']);
    expect(has).toBe(1);
  });

  it('the same timer told twice counts once', async () => {
    has = null;
    await timerEnded(UID, DAY, timer('t', 12 * 60), []);
    await timerEnded(UID, DAY, timer('t', 12 * 60), []);
    has = 0;
    await flush();
    expect(has).toBe(12);
  });

  it('a reading that couldn’t be queued stays held', async () => {
    has = null;
    await timerEnded(UID, DAY, timer('t', 12 * 60), []);
    await expect(saveHeldReadings(UID, () => true, async () => Promise.reject(new Error('no')))).rejects.toThrow('no');
    restart();
    await saveHeldReadings(UID, () => true, queue);
    expect(sent).toHaveLength(1);
  });

  it('yesterday’s, held, isn’t today’s time: it becomes yesterday’s reading', async () => {
    has = null;
    await timerEnded(UID, '2026-11-24', timer('t', 12 * 60, '2026-11-24'), []);
    has = 0;
    await addCounted(UID, DAY, 2 * M, false);
    await flush();
    await saveHeldReadings(UID, (d) => d !== DAY, queue);
    expect(has).toBe(2);
    expect(sent.map((o) => (o.kind === 'reading.add' ? o.session.date : o.kind))).toEqual(['session.time', '2026-11-24']);
  });

  it('a revision on screen is told when a timer starts or ends over it, and no longer once left', () => {
    const asked: boolean[] = [];
    const left = revisionOpened((under) => void asked.push(under === true));
    expect(revisionOpen()).toBe(true);
    bankRevising(false);
    bankRevising(true);
    left();
    left();
    bankRevising(true);
    expect([asked, revisionOpen()]).toEqual([[false, true], false]);
  });
});
