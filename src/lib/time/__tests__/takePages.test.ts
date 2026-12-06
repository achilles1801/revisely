// A take's seconds go to the pages it recited (SESS-12; Majd, Dec 6 2026: "pace is still messed up seems like it wasn't fixed").
import AsyncStorage from '@react-native-async-storage/async-storage';
import { resetAdoptedForTests } from '../../offline/reset';
import type { OutboxOp } from '../../offline/ops';
import { addCounted, flushTime, resetRevisingForTests, takeEnded, timerEnded } from '../revising';
import { takePageMs } from '../takePages';

// Pages of 10 words: page 1 is words 0–9, page 2 words 10–19, page 3 words 20–29.
const words = { pageOf: (w: number) => Math.floor(w / 10) + 1, pageRange: (p: number): [number, number] => [(p - 1) * 10, p * 10] };
const DAY = '2026-12-06';
const M = 60_000;
const at = (m: number) => Date.UTC(2026, 11, 6, 15, 0) + m * M;
let sent: OutboxOp[] = [];
const flush = () => flushTime('u', DAY, () => 0, async (op) => void sent.push(op));
const secs = () => (sent.at(-1) as Extract<OutboxOp, { kind: 'session.time' }>).pageSecs?.secs;

beforeEach(async () => {
  await AsyncStorage.clear();
  resetAdoptedForTests();
  resetRevisingForTests();
  sent = [];
});

describe('[SESS-12] a take’s seconds, by the pages it recited', () => {
  it('by when it reached each page; without word times, by the words each page had', () => {
    const time = (w: number) => ({ 10: 50, 20: 150 })[w] ?? null;
    expect(takePageMs(words, 5, 25, 200, time)).toEqual({ 1: 50_000, 2: 100_000, 3: 50_000 });
    expect(takePageMs(words, 5, 25, 210, () => null)).toEqual({ 1: 50_000, 2: 100_000, 3: 60_000 });
  });

  it('[SESS-11] with no timer and time not counted, a take gives its pages their seconds', async () => {
    await takeEnded('u', DAY, { id: 'k1', from: at(0), to: at(5) }, { 1: 2 * M, 2: 3 * M });
    await flush();
    expect(secs()).toEqual({ 1: 120, 2: 180 });
  });

  it('[SESS-11] under a timer (the clock gives the pages their time), the take gives them nothing more: each moment once', async () => {
    // The clock under the timer, counting off: the pages' time from 0 to 5 minutes.
    await addCounted('u', DAY, 5 * M, true, { page: 1, counts: false, at: at(5) });
    await takeEnded('u', DAY, { id: 'k1', from: at(0), to: at(5) }, { 1: 5 * M });
    await timerEnded('u', DAY, { id: 't', session: { date: DAY, startedAt: at(0), endedAt: at(5), durationSeconds: 300, mode: 'stopwatch', targetSeconds: null, pages: [], pagesVisited: [] } }, [1], [[at(0), at(5)]]);
    await flush();
    expect(secs()).toEqual({ 1: 300 });
  });
});
