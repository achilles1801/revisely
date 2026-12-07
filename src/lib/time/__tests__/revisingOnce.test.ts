// A revision's time counts each moment once (SESS-11; Majd, Dec 5 2026: "id imagine it'd be additive so it'd just add up all the time
// spent ... and it'd be mindful of duplicates"), and is its timers' rows added up (ACT-64; Majd, Dec 7 2026: "idk what numbers on there to
// add up to give me 24"): a take's minutes are Recited's, and the day's time counts them once (dayFacts).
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
  it('a take made in it is not its time (it is Recited’s), with the timer off and time not counted; its pages still get their seconds', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(12) }, { '238': 12 * M });
    await flush();
    expect(has).toBe(0);
    expect(sent.at(-1)?.pageSecs?.secs).toEqual({ '238': 720 });
  });

  it('[ACT-64] its minutes are its timers’ rows added up, each to the minute: 3 and 15 make 18, never 19', async () => {
    await timerEnded(UID, DAY, timer('t1', at(0), at(0) + 205_000), [], [[at(0), at(0) + 205_000]]);
    await timerEnded(UID, DAY, timer('t2', at(30), at(30) + 925_000), [], [[at(30), at(30) + 925_000]]);
    await flush();
    expect(sent.at(-1)?.timed?.map((x) => x.minutes)).toEqual([3, 15]);
    expect(has).toBe(18);
  });

  it('the timer over a take: the timer’s whole number, whichever ends first', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(10), to: at(22) });
    await timerEnded(UID, DAY, timer('t1', at(0), at(88)), [], [[at(0), at(88)]]);
    await flush();
    expect(has).toBe(88);

    resetRevisingForTests();
    await AsyncStorage.clear();
    has = 0;
    await timerEnded(UID, DAY, timer('t1', at(0), at(88)), [], [[at(0), at(88)]]);
    await takeEnded(UID, DAY, { id: 'k1', from: at(10), to: at(22) });
    await flush();
    expect(has).toBe(88);
  });

  it('time counted by itself around a take is the clock’s alone', async () => {
    await addCounted(UID, DAY, 8 * M, false, { at: at(8) });
    await takeEnded(UID, DAY, { id: 'k1', from: at(2), to: at(14) });
    await addCounted(UID, DAY, 6 * M, false, { at: at(16) });
    await flush();
    // 0–8 and 10–16 counted; the take adds nothing.
    expect(has).toBe(14);
  });

  it('the same take written twice (its marks changed after) gives its pages their seconds once', async () => {
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(5) }, { '238': 5 * M });
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(5) }, { '238': 5 * M });
    await flush();
    expect(sent.at(-1)?.pageSecs?.secs).toEqual({ '238': 300 });
  });

  it('a take counted as the revision’s time before Dec 7 2026 (kept on the phone) is not counted again', async () => {
    await AsyncStorage.setItem(
      `@revisely_revising_time:v1:${UID}`,
      JSON.stringify({ day: DAY, ms: 12 * M, added: 12, pages: [], pageMs: {}, under: { ms: 0, pages: [], pageMs: {} }, spans: [{ id: 'take:k1', from: at(0), to: at(12) }], held: [], sending: null, made: { at: 0 } }),
    );
    has = 12;
    await takeEnded(UID, DAY, { id: 'k1', from: at(0), to: at(12) }, { '238': 12 * M });
    await timerEnded(UID, DAY, timer('t1', at(20), at(30)), [], [[at(20), at(30)]]);
    await flush();
    expect(has).toBe(22);
    expect(sent.at(-1)?.pageSecs).toBeUndefined();
  });

  it('covered counts each moment once', () => {
    expect(covered([{ id: 'a', from: 0, to: 10 }, { id: 'b', from: 5, to: 15 }, { id: 'c', from: 20, to: 25 }])).toBe(20);
  });
});
