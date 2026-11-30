import AsyncStorage from '@react-native-async-storage/async-storage';
import type { UserPage } from '../../../types';
import { ayahsOnPage } from '../../ayahKeys';
import { currentAccount, queueChange } from '../../offline/queue';
import { markAyahs, type MarkDeps } from '../mark';
import { heldTimed, holdTimed, resetTimedForTests, saveHeld, type TimedReading } from '../timed';

jest.mock('../../offline/queue', () => ({ queueChange: jest.fn(async () => undefined), currentAccount: jest.fn(() => 'u1') }));
const queue = queueChange as unknown as jest.Mock;
const account = currentAccount as unknown as jest.Mock;
const kinds = () => queue.mock.calls.map(([op]) => op.kind as string);
const reading = (id: string): TimedReading => ({ id, session: { date: '2026-11-30', startedAt: 0, endedAt: 720_000, durationSeconds: 720, mode: 'stopwatch', targetSeconds: null, pages: [21], pagesVisited: [21] } });
const PAGE = ayahsOnPage(21);
const pages = (): UserPage[] =>
  Array.from({ length: 604 }, (_, i) => ({ pageNumber: i + 1, status: 'not_memorized', dateMemorized: null, weaknessRating: 4, lastRevisedDate: null, totalRevisionCount: 0, skipCount: 0 }) as UserPage);
const updatePages = jest.fn(async () => undefined);
const saveUser = jest.fn(async () => undefined);
const deps = (over: Partial<MarkDeps> = {}): MarkDeps => ({ uid: 'u1', day: '2026-11-30', pages, user: () => null, updatePages: updatePages as never, saveUser: saveUser as never, ...over });
const held = async () => (await heldTimed('u1')).map((r) => r.id);

beforeEach(async () => {
  await AsyncStorage.clear();
  resetTimedForTests();
  queue.mockReset().mockResolvedValue(undefined);
  account.mockReset().mockReturnValue('u1');
  updatePages.mockReset().mockResolvedValue(undefined);
  await holdTimed('u1', reading('a'));
});

describe('[MEM-16] a mark and the time held for it', () => {
  it('carries its minutes, and lets it go once it is queued', async () => {
    await markAyahs(PAGE, deps());
    expect(queue.mock.calls[0][0]).toMatchObject({ kind: 'memorization.mark', day: '2026-11-30', pages: [21], verses: PAGE, minutes: 12 });
    expect(await held()).toEqual([]);
  });
  it.each([['the pages', () => updatePages.mockRejectedValueOnce(new Error('no'))], ['the queue', () => queue.mockRejectedValueOnce(new Error('no'))]])('%s refusing it loses no time: it is held still, and saved as a reading', async (_, refuse) => {
    refuse();
    await expect(markAyahs(PAGE, deps())).rejects.toThrow('no');
    expect(await held()).toEqual(['a']);
    queue.mockClear();
    await saveHeld('u1');
    expect(kinds()).toEqual(['reading.add']);
  });
  it('signed out before it, or between its two writes, it writes nothing more for whoever is signed in', async () => {
    account.mockReturnValue('u2');
    await expect(markAyahs(PAGE, deps())).rejects.toThrow('another account');
    expect([updatePages.mock.calls.length, kinds()]).toEqual([0, []]);
    account.mockReturnValue('u1');
    updatePages.mockImplementationOnce(async () => void account.mockReturnValue('u2'));
    await expect(markAyahs(PAGE, deps())).rejects.toThrow('another account');
    expect(kinds()).toEqual([]);
    expect(await held()).toEqual(['a']);
  });
  it('leaving the page while it is being written saves none of its time a second time', async () => {
    let left: Promise<void> | undefined;
    updatePages.mockImplementationOnce(async () => void (left = saveHeld('u1')));
    await markAyahs(PAGE, deps());
    await left;
    expect(kinds()).toEqual(['memorization.mark']);
  });
  it('nothing left to mark: nothing is written, and the time is held still', async () => {
    const all = () => pages().map((p) => ({ ...p, status: 'memorized' as const }));
    expect(await markAyahs(PAGE, deps({ pages: all }))).toBeNull();
    expect([kinds(), await held()]).toEqual([[], ['a']]);
  });
});

describe('[MEM-16] Undo', () => {
  const marked = async () => {
    const done = await markAyahs(PAGE, deps());
    queue.mockClear();
    return done!.undo;
  };
  it('takes the ayahs back, and its time is the reading it would have been', async () => {
    await (await marked())();
    expect(kinds()).toEqual(['memorization.unmark', 'reading.add']);
    expect(queue.mock.calls[0][0]).toMatchObject({ day: '2026-11-30', pages: [], verses: PAGE });
    expect(await held()).toEqual([]);
  });
  it('puts back how memorized the page was, and nothing else of it: a rating and a revision given meanwhile stay', async () => {
    const old = { status: 'in_progress' as const, verses: PAGE.slice(0, 2), dateMemorized: '2026-11-01T12:00:00.000Z' };
    const before = pages().map((p) => (p.pageNumber === 21 ? { ...p, ...old } : p));
    let now = before;
    const done = await markAyahs(PAGE, deps({ pages: () => now }));
    const since = { weaknessRating: 1 as never, lastRevisedDate: '2026-11-30T15:00:00.000Z', totalRevisionCount: 7, skipCount: 2 };
    now = before.map((p) => (p.pageNumber === 21 ? { ...p, status: 'memorized' as const, dateMemorized: '2026-11-30T12:00:00.000Z', verses: undefined, ...since } : p.pageNumber === 22 ? { ...p, ...since } : p));
    updatePages.mockClear();
    await done!.undo();
    const [back, changed] = updatePages.mock.calls[0] as unknown as [UserPage[], number[]];
    expect(changed).toEqual([21]);
    expect(back[20]).toEqual({ ...before[20], ...old, ...since });
    expect(back[21]).toEqual(now[21]);
  });
  it('an ayah of the page marked since, another way, stays: only the mark’s own go back', async () => {
    const few = PAGE.slice(0, 3);
    let now = pages();
    const done = await markAyahs(few, deps({ pages: () => now }));
    // Meanwhile the day's + marks two more of it.
    now = pages().map((p) => (p.pageNumber === 21 ? { ...p, status: 'in_progress' as const, verses: PAGE.slice(0, 5), dateMemorized: '2026-11-30T12:00:00.000Z' } : p));
    updatePages.mockClear();
    await done!.undo();
    const [back] = updatePages.mock.calls[0] as unknown as [UserPage[], number[]];
    expect(back[20]).toMatchObject({ status: 'in_progress', verses: PAGE.slice(3, 5) });
  });
  it('refused part-way, its time is held, and the next start saves it', async () => {
    const undo = await marked();
    queue.mockRejectedValueOnce(new Error('no'));
    await expect(undo()).rejects.toThrow('no');
    expect(await held()).toEqual(['a']);
    queue.mockClear();
    await saveHeld('u1');
    expect(kinds()).toEqual(['reading.add']);
  });
  it('the reading alone refused, it is held still', async () => {
    const undo = await marked();
    queue.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('no'));
    await undo();
    expect(await held()).toEqual(['a']);
  });
  it('signed in as another account, it writes nothing', async () => {
    const undo = await marked();
    account.mockReturnValue('u2');
    await expect(undo()).rejects.toThrow('another account');
    expect(kinds()).toEqual([]);
  });
});
