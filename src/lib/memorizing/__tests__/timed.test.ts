import AsyncStorage from '@react-native-async-storage/async-storage';
import { claim, heldTimed, holdTimed, letGo, memorizingPageOpen, memorizingPageOpened, onTimedHeld, resetTimedForTests, saveHeld, timedMinutes, type TimedReading } from '../timed';
import { currentAccount, queueChange } from '../../offline/queue';

jest.mock('../../offline/queue', () => ({ queueChange: jest.fn(async () => undefined), currentAccount: jest.fn(() => 'u1') }));
const queue = queueChange as unknown as jest.Mock;
const account = currentAccount as unknown as jest.Mock;
const queued = () => queue.mock.calls.map(([op]) => op.id as string);
/** What is held, let go of. */
const take = async (uid: string) => {
  const readings = await heldTimed(uid);
  await letGo(uid, readings.map((r) => r.id));
  return readings;
};

const reading = (id: string, seconds: number): TimedReading => ({ id, session: { date: '2026-11-30', startedAt: 0, endedAt: seconds * 1000, durationSeconds: seconds, mode: 'stopwatch', targetSeconds: null, pages: [21], pagesVisited: [21] } });

beforeEach(async () => {
  await AsyncStorage.clear();
  resetTimedForTests();
  queue.mockReset().mockResolvedValue(undefined);
  account.mockReset().mockReturnValue('u1');
});

describe('[MEM-16] time held for a mark', () => {
  it('is kept through a restart, and taken once', async () => {
    await holdTimed('u1', reading('a', 300));
    await holdTimed('u1', reading('b', 60));
    resetTimedForTests();
    expect((await take('u1')).map((r) => r.id)).toEqual(['a', 'b']);
    expect(await take('u1')).toEqual([]);
    resetTimedForTests();
    expect(await take('u1')).toEqual([]);
  });
  it('is each account’s own: another’s is never taken, nor lost', async () => {
    await holdTimed('u1', reading('a', 300));
    await holdTimed('u2', reading('b', 60));
    expect((await take('u2')).map((r) => r.id)).toEqual(['b']);
    expect((await take('u1')).map((r) => r.id)).toEqual(['a']);
  });
  it('held twice under one id is held once', async () => {
    await holdTimed('u1', reading('a', 300));
    await holdTimed('u1', reading('a', 300));
    expect(await take('u1')).toHaveLength(1);
  });
  it('says each time it holds, and a broken copy is none', async () => {
    const heard: number[] = [];
    const off = onTimedHeld((s) => heard.push(s));
    await holdTimed('u1', reading('a', 300));
    off();
    await holdTimed('u1', reading('b', 60));
    expect(heard).toEqual([300]);
    await AsyncStorage.setItem('@revisely_memorizing_timed:v1:u3', '{not json');
    expect(await take('u3')).toEqual([]);
  });
  it('whole minutes, one at least once there is any', () => {
    expect([[], [20], [89], [300, 45], [12 * 60]].map((list) => timedMinutes(list.map((s, i) => reading(String(i), s))))).toEqual([0, 1, 1, 6, 12]);
  });
  it('a page is open until each that opened has closed, once each', () => {
    const a = memorizingPageOpened();
    const b = memorizingPageOpened();
    a();
    a();
    expect(memorizingPageOpen()).toBe(true);
    b();
    expect(memorizingPageOpen()).toBe(false);
  });
});

describe('[MEM-16] saving it as readings loses none of it', () => {
  const ids = async (uid = 'u1') => (await heldTimed(uid)).map((r) => r.id);
  it('each is let go only once it is queued: a refusal keeps it and what is after it', async () => {
    for (const id of ['a', 'b', 'c']) await holdTimed('u1', reading(id, 60));
    queue.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('full'));
    await saveHeld('u1');
    expect(await ids()).toEqual(['b', 'c']);
    // The next start.
    resetTimedForTests();
    queue.mockClear().mockResolvedValue(undefined);
    await saveHeld('u1');
    expect(queued()).toEqual(['b', 'c']);
    expect(await ids()).toEqual([]);
  });
  it('signed out, or another account by then: nothing is written for it, and it waits for its own', async () => {
    await holdTimed('u1', reading('a', 60));
    for (const who of [null, 'u2']) {
      account.mockReturnValue(who);
      await saveHeld('u1');
    }
    expect(queued()).toEqual([]);
    account.mockReturnValue('u2');
    await saveHeld('u2');
    expect(queued()).toEqual([]);
    resetTimedForTests();
    account.mockReturnValue('u1');
    await saveHeld('u1');
    expect(queued()).toEqual(['a']);
  });
  it('another account signs in between two of them: the second stays', async () => {
    for (const id of ['a', 'b']) await holdTimed('u1', reading(id, 60));
    queue.mockImplementationOnce(async () => void account.mockReturnValue('u2'));
    await saveHeld('u1');
    expect(queued()).toEqual(['a']);
    expect(await ids()).toEqual(['b']);
  });
  it('let go at the next start, before anything else has asked the phone, it is gone from the phone too', async () => {
    await holdTimed('u1', reading('a', 60));
    resetTimedForTests();
    await letGo('u1', ['a']);
    resetTimedForTests();
    expect(await ids()).toEqual([]);
  });
  it('time a mark is being written with is left to it, and is there again when the mark failed', async () => {
    await holdTimed('u1', reading('a', 60));
    const release = claim(['a']);
    await saveHeld('u1');
    expect(queued()).toEqual([]);
    release();
    await saveHeld('u1');
    expect(queued()).toEqual(['a']);
  });
});
