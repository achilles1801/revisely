// A revision's time counts each moment once (SESS-11; Majd, Dec 5 2026: "id imagine it'd be additive so it'd just add up all the time
// spent ... and it'd be mindful of duplicates"), and is its rows added up (ACT-64; Dec 7: "idk what numbers on there to add up to give me
// 24"): its timers' and the takes made in it (Dec 8: "this was a mix of doing recorded sessions and later doing (on its own) timer
// sessions").
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OutboxOp } from '../../offline/ops';
import { resetAdoptedForTests } from '../../offline/reset';
import { addCounted, covered, flushTime, resetRevisingForTests, takeEnded, timerEnded } from '../revising';

const UID = 'u1';
const DAY = '2026-12-05';
const M = 60_000;
const at = (m: number) => Date.UTC(2026, 11, 5, 15, 0) + m * M;

let has = 0;
let sent: Extract<OutboxOp, { kind: 'session.time' }>[] = [];
const queue = async (op: OutboxOp) => {
  if (op.kind !== 'session.time') return;
  sent.push(op);
  if (has < op.atLeast) has += op.minutes;
};
const flush = () => flushTime(UID, DAY, () => has, queue);
const timer = (id: string, from: number, to: number) => ({
  id,
  session: { date: DAY, startedAt: from, endedAt: to, durationSeconds: (to - from) / 1000, mode: 'stopwatch' as const, targetSeconds: null, pages: [], pagesVisited: [] },
});

beforeEach(async () => {
  await AsyncStorage.clear();
  resetAdoptedForTests();
  resetRevisingForTests();
  has = 0;
  sent = [];
});

describe('[SESS-11] a revision’s time, each moment once', () => {
  it('a take made in it is a row of it: its minutes, with the timer off and time not counted; its pages get their seconds', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(12) }, { '238': 12 * M });
    await flush();
    expect(has).toBe(12);
    expect(sent.at(-1)?.timed).toEqual([{ id: 'take:k1', from: at(0), to: at(12), minutes: 12, added: 12 }]);
    expect(sent.at(-1)?.pageSecs?.secs).toEqual({ '238': 720 });
  });

  it('[ACT-64] Majd’s Dec 7: takes of 5 and 7 minutes, then a timer of 11, are three rows that make 23', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(7), to: at(7) + 315_000 });
    await takeEnded(UID, DAY, { id: 'k2', from: at(13), to: at(13) + 438_000 });
    await timerEnded(UID, DAY, timer('t1', at(23), at(34)), [], [[at(23), at(34)]]);
    await flush();
    expect(sent.at(-1)?.timed?.map((x) => [x.id, x.minutes, x.added])).toEqual([
      ['take:k1', 5, 5],
      ['take:k2', 7, 7],
      ['t1', 11, 11],
    ]);
    expect(has).toBe(23);
  });

  it('[ACT-64] its timers’ rows add up to the minute: 3 and 15 make 18, never 19', async () => {
    await timerEnded(UID, DAY, timer('t1', at(0), at(0) + 205_000), [], [[at(0), at(0) + 205_000]]);
    await timerEnded(UID, DAY, timer('t2', at(30), at(30) + 925_000), [], [[at(30), at(30) + 925_000]]);
    await flush();
    expect(sent.at(-1)?.timed?.map((x) => x.minutes)).toEqual([3, 15]);
    expect(has).toBe(18);
  });

  it('a take under the timer counts once, whichever ends first', async () => {
    // The take ends while the timer runs: the timer adds what the take didn't.
    await takeEnded(UID, DAY, { id: 'k1', from: at(10), to: at(22) });
    await timerEnded(UID, DAY, timer('t1', at(0), at(88)), [], [[at(0), at(88)]]);
    await flush();
    expect(has).toBe(88);
    expect(sent.at(-1)?.timed?.map((x) => [x.id, x.added])).toEqual([
      ['take:k1', 12],
      ['t1', 76],
    ]);

    resetRevisingForTests();
    await AsyncStorage.clear();
    has = 0;
    // The timer ended first, the take inside it after: the take adds nothing.
    await timerEnded(UID, DAY, timer('t1', at(0), at(88)), [], [[at(0), at(88)]]);
    await takeEnded(UID, DAY, { id: 'k1', from: at(10), to: at(22) });
    await flush();
    expect(has).toBe(88);
  });

  it('time counted by itself around a take counts each moment once', async () => {
    await addCounted(UID, DAY, 8 * M, false, { at: at(8) });
    await takeEnded(UID, DAY, { id: 'k1', from: at(2), to: at(14) });
    await addCounted(UID, DAY, 6 * M, false, { at: at(16) });
    await flush();
    // 0–8 counted, 2–14 the take (6 of it new), 10–16 counted (2 of it new): 0 to 16.
    expect(has).toBe(16);
  });

  it('the same take written twice (its marks changed after) counts once', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(5) }, { '238': 5 * M });
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(5) }, { '238': 5 * M });
    await flush();
    expect(has).toBe(5);
    expect(sent.at(-1)?.pageSecs?.secs).toEqual({ '238': 300 });
  });

  it('a take kept on the phone from before (Dec 5–7 2026) is not counted again', async () => {
    // Dec 7: a take was Recited's alone, kept by id.
    await AsyncStorage.setItem(
      `@revisely_revising_time:v1:${UID}`,
      JSON.stringify({ day: DAY, ms: 0, added: 0, pages: [], pageMs: {}, under: { ms: 0, pages: [], pageMs: {} }, takes: ['k1'], spans: [], held: [], sending: null, made: { at: 0 } }),
    );
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(12) });
    await timerEnded(UID, DAY, timer('t1', at(20), at(30)), [], [[at(20), at(30)]]);
    await flush();
    expect(has).toBe(10);
    // Dec 5: its time in the clock's count, its stretch kept.
    resetRevisingForTests();
    await AsyncStorage.clear();
    has = 12;
    await AsyncStorage.setItem(
      `@revisely_revising_time:v1:${UID}`,
      JSON.stringify({ day: DAY, ms: 12 * M, added: 12, pages: [], pageMs: {}, under: { ms: 0, pages: [], pageMs: {} }, spans: [{ id: 'take:k1', from: at(0), to: at(12) }], held: [], sending: null, made: { at: 0 } }),
    );
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(12) });
    await flush();
    expect(has).toBe(12);
  });

  it('covered counts each moment once', () => {
    expect(covered([{ id: 'a', from: 0, to: 10 }, { id: 'b', from: 5, to: 15 }, { id: 'c', from: 20, to: 25 }])).toBe(20);
  });
});
