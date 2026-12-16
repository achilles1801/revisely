import AsyncStorage from '@react-native-async-storage/async-storage';
import { enqueue } from '../../offline/outbox';
import { startDraft } from '../session';
import { noteResetAdopted, resetAdoptedForTests } from '../../offline/reset';
import { dropSession, endLeftOver, endSession, forgetSessions, keepDraft, resetSessionStoreForTests } from '../sessionStore';
import { heldTimed, holdTimed, resetTimedForTests, type TimedReading } from '../timed';

jest.mock('../../offline/outbox', () => ({ enqueue: jest.fn(async () => undefined) }));
jest.mock('../../offline/sync', () => ({ requestFlush: jest.fn() }));
jest.mock('../../offline/queue', () => ({ queueChange: jest.fn(async () => undefined), currentAccount: () => 'someone else' }));
const mockRecordings = jest.fn(async () => [] as { id: string; createdAt: number }[]);
jest.mock('../../recordings', () => ({ listRecordings: () => mockRecordings() }));
const mockRecords = jest.fn((): unknown[] => []);
jest.mock('../../reciteMemory/store', () => ({ memoryRecords: () => mockRecords() }));

const queue = enqueue as unknown as jest.Mock;
const T = 1_800_000_000_000;
const draft = () => startDraft('s1', '2026-11-30', 21, T);
const reading = (id: string, seconds: number): TimedReading => ({ id, session: { date: '2026-11-30', startedAt: 0, endedAt: 1, durationSeconds: seconds, mode: 'stopwatch', targetSeconds: null, pages: [], pagesVisited: [] } });
const held = async () => (await heldTimed('u1')).map((r) => r.id);
const left = async (uid = 'u1') => (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(`@revisely_memorizing_session:v1:${uid}:`)).length;

beforeEach(async () => {
  await AsyncStorage.clear();
  resetAdoptedForTests();
  resetTimedForTests();
  resetSessionStoreForTests();
  queue.mockReset().mockResolvedValue(undefined);
  mockRecordings.mockReset().mockResolvedValue([]);
  mockRecords.mockReset().mockReturnValue([]);
});

describe('[MEM-19] a session ended', () => {
  it('is in its own account’s outbox, whoever is signed in, with its time and what was made during it, and nothing is left behind', async () => {
    await keepDraft('u1', draft());
    await holdTimed('u1', reading('a', 300));
    mockRecordings.mockResolvedValue([{ id: 'before', createdAt: T - 1 }, { id: 'in', createdAt: T + 5 }, { id: 'after', createdAt: T + 90_000 }]);
    mockRecords.mockReturnValue([{ id: 't1', kind: 'take', createdAt: T + 9 }, { id: 'c1', kind: 'clear', createdAt: T + 9 }, { id: 't2', kind: 'take', createdAt: T - 9 }]);
    await endSession('u1', draft(), [2142], T + 60_000);
    expect(queue.mock.calls).toEqual([['u1', { kind: 'memorizing.put', session: expect.objectContaining({ id: 's1', timedSecs: 300, ayahs: [2142], recordings: ['in'], takes: ['t1'], pages: [21] }) }, T + 60_000]]);
    expect([await held(), await left()]).toEqual([[], 0]);
  });
  it('refused by the queue, it loses nothing: the next start puts the very same record, once', async () => {
    await keepDraft('u1', draft());
    await holdTimed('u1', reading('a', 300));
    queue.mockRejectedValueOnce(new Error('full'));
    await expect(endSession('u1', draft(), [2142], T + 60_000)).rejects.toThrow('full');
    expect(await held()).toEqual(['a']);
    const asked = queue.mock.calls[0][1];
    queue.mockClear();
    resetTimedForTests();
    resetSessionStoreForTests();
    await endLeftOver('u1');
    expect(queue.mock.calls).toEqual([['u1', asked, T + 60_000]]);
    expect([await held(), await left()]).toEqual([[], 0]);
    await endLeftOver('u1');
    expect(queue).toHaveBeenCalledTimes(1);
  });
  it('the app closed on the page: ended at the next start where it was last seen, worked on, with its time', async () => {
    const d = { ...draft(), seenAt: T + 180_000 };
    await keepDraft('u1', d);
    await holdTimed('u1', reading('a', 300));
    await endLeftOver('u1');
    expect(queue.mock.calls[0][1].session).toMatchObject({ ayahs: [], endedAt: T + 180_000, heldSecs: 180, timedSecs: 300 });
  });
  it('with nothing to keep, nothing is written and nothing is left; another account’s is never touched', async () => {
    await keepDraft('u2', draft());
    await keepDraft('u1', draft());
    expect(await endSession('u1', draft(), [], T + 1_000)).toBeNull();
    expect([queue.mock.calls.length, await left()]).toEqual([0, 0]);
    await endLeftOver('u1');
    expect(queue).not.toHaveBeenCalled();
    await endLeftOver('u2');
    expect(await left('u2')).toBe(0);
  });
  it('a broken copy is none', async () => {
    for (const raw of ['{', '{}', '[]', 'null', '{"draft":{}}', '{"ended":{"id":"x"}}']) {
      await AsyncStorage.setItem('@revisely_memorizing_session:v1:u1:x', raw);
      await endLeftOver('u1');
    }
    expect(queue).not.toHaveBeenCalled();
  });
  it('taken back, it is deleted by its id', async () => {
    await dropSession('u1', 's1');
    expect(queue.mock.calls).toEqual([['u1', { kind: 'memorizing.delete', id: 's1' }]]);
  });

  describe('nothing written late comes back over it', () => {
    const marked = () => queue.mock.calls.filter(([, op]) => op.kind === 'memorizing.put').map(([, op]) => [op.session.id, op.session.ayahs]);
    const slowly = () => {
      // The phone's next write waits until it is let through.
      let through: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (through = resolve));
      const real = AsyncStorage.setItem as unknown as jest.Mock;
      const was = real.getMockImplementation()!;
      real.mockImplementationOnce(async (...a: unknown[]) => {
        await gate;
        return was(...a);
      });
      return () => through();
    };
    it('a draft still being written as it ends lands before its end, and its one record is the marked one', async () => {
      const through = slowly();
      const late = keepDraft('u1', draft());
      const ended = endSession('u1', draft(), [2142], T + 60_000);
      // Long enough for an end that didn't wait for it to be over: only then is the draft's write let through.
      for (let i = 0; i < 200; i++) await Promise.resolve();
      through();
      await Promise.all([late, ended]);
      expect(await left()).toBe(0);
      await endLeftOver('u1');
      expect(marked()).toEqual([['s1', [2142]]]);
    });
    it('a draft asked to be written after its end has begun, or after it, is never written', async () => {
      const ended = endSession('u1', draft(), [2142], T + 60_000);
      await keepDraft('u1', { ...draft(), seenAt: T + 70_000 });
      await ended;
      await keepDraft('u1', { ...draft(), seenAt: T + 80_000 });
      expect(await left()).toBe(0);
      resetSessionStoreForTests();
      await endLeftOver('u1');
      expect(marked()).toEqual([['s1', [2142]]]);
    });
    it('the next one opened while it is still on its way: neither writes over the other, and both are kept', async () => {
      queue.mockRejectedValueOnce(new Error('full'));
      const first = endSession('u1', draft(), [2142], T + 60_000).catch(() => undefined);
      await keepDraft('u1', { ...startDraft('s2', '2026-11-30', 22, T + 61_000), seenAt: T + 200_000 });
      await first;
      expect(await left()).toBe(2);
      queue.mockClear();
      resetSessionStoreForTests();
      await endLeftOver('u1');
      expect(marked().sort()).toEqual([['s1', [2142]], ['s2', []]]);
      expect(await left()).toBe(0);
    });
  });
});

describe('[MEM-19] [RESET-2] held for data the account no longer has', () => {
  const MARK = T + 3_600_000;
  const start = async () => {
    await endLeftOver('u1');
    return queue.mock.calls.length;
  };

  it('forgotten (deleted, reset, a scenario loaded): nothing is left, one on its way to the outbox too, and another account’s stays', async () => {
    await keepDraft('u1', { ...draft(), seenAt: T + 120_000 });
    queue.mockRejectedValueOnce(new Error('full'));
    await expect(endSession('u1', startDraft('s2', '2026-11-30', 21, T), [2142], T + 60_000)).rejects.toThrow('full');
    await keepDraft('u2', startDraft('s3', '2026-11-30', 21, T));
    queue.mockClear();
    await forgetSessions('u1');
    expect([await left('u1'), await left('u2')]).toEqual([0, 1]);
    expect(await start()).toBe(0);
  });

  it('reset on another phone: dropped at the next start, never ended as a session of the new data; one after it is kept', async () => {
    noteResetAdopted('u1', null);
    // Two minutes on the page: something to keep, if it were kept.
    await keepDraft('u1', { ...draft(), seenAt: T + 120_000 });
    resetSessionStoreForTests();
    noteResetAdopted('u1', MARK);
    expect(await start()).toBe(0);
    expect(await left()).toBe(0);
    await keepDraft('u1', { ...startDraft('s2', '2026-11-30', 21, MARK + 1000), seenAt: MARK + 120_000 });
    resetSessionStoreForTests();
    expect(await start()).toBe(1);
  });

  it('the mark not known yet: it is put as of when it was last seen, for the outbox to drop if that was before the reset', async () => {
    await keepDraft('u1', { ...draft(), seenAt: T + 120_000 });
    resetSessionStoreForTests();
    expect(await start()).toBe(1);
    expect(queue.mock.calls[0][2]).toBe(T + 120_000);
    // Kept before it said what it was held for: by its own time.
    await AsyncStorage.setItem('@revisely_memorizing_session:v1:u1:old', JSON.stringify({ draft: { ...draft(), id: 'old', seenAt: T + 180_000 } }));
    resetSessionStoreForTests();
    noteResetAdopted('u1', MARK);
    expect(await start()).toBe(1);
    expect(await left()).toBe(0);
  });
});
