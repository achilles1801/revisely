import AsyncStorage from '@react-native-async-storage/async-storage';
import { enqueue } from '../../offline/outbox';
import { startDraft } from '../session';
import { dropSession, endLeftOver, endSession, keepDraft } from '../sessionStore';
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
const left = () => AsyncStorage.getItem('@revisely_memorizing_session:v1:u1');

beforeEach(async () => {
  await AsyncStorage.clear();
  resetTimedForTests();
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
    expect(queue.mock.calls).toEqual([['u1', { kind: 'memorizing.put', session: expect.objectContaining({ id: 's1', timedSecs: 300, ayahs: [2142], recordings: ['in'], takes: ['t1'], pages: [21] }) }]]);
    expect([await held(), await left()]).toEqual([[], null]);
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
    await endLeftOver('u1');
    expect(queue.mock.calls).toEqual([['u1', asked]]);
    expect([await held(), await left()]).toEqual([[], null]);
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
    expect([queue.mock.calls.length, await left()]).toEqual([0, null]);
    await endLeftOver('u1');
    expect(queue).not.toHaveBeenCalled();
    await endLeftOver('u2');
    expect(await AsyncStorage.getItem('@revisely_memorizing_session:v1:u2')).toBeNull();
  });
  it('a broken copy is none', async () => {
    for (const raw of ['{', '{}', '[]', 'null', '{"draft":{}}', '{"ended":{"id":"x"}}']) {
      await AsyncStorage.setItem('@revisely_memorizing_session:v1:u1', raw);
      await endLeftOver('u1');
    }
    expect(queue).not.toHaveBeenCalled();
  });
  it('taken back, it is deleted by its id', async () => {
    await dropSession('u1', 's1');
    expect(queue.mock.calls).toEqual([['u1', { kind: 'memorizing.delete', id: 's1' }]]);
  });
});
