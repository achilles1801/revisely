// Saving an edited Memorized entry (MEM-15): what it waits for, and what it counts as held elsewhere.
import { act, renderHook } from '@testing-library/react-native';
import { ayahsOnPage } from '../../../lib/ayahKeys';
import { addAyahs, memorizedAyahs } from '../../../lib/memorizedAyahs';
import { OTHER_ITEMS_MS, useMemorizedEntryEdit } from '../useMemorizedEntryEdit';
import type { UserPage } from '../../../types';

const P = 562;
const on = ayahsOnPage(P);
const next = ayahsOnPage(P + 1);
const DAY = '2026-11-02';
const bare = Array.from({ length: 604 }, (_, i) => ({ pageNumber: i + 1, status: 'not_memorized', dateMemorized: null }) as unknown as UserPage);
const mockPages = addAyahs(bare, [...on, ...next], `${DAY}T12:00:00.000Z`).pages;
const mockUpdatePages = jest.fn(async (..._: unknown[]) => undefined);
let mockItems: () => Promise<unknown[]> = async () => [];
let mockWaiting: unknown[] = [];
const mockQueue = jest.fn(async (..._: unknown[]) => undefined);

jest.mock('../../../context/AppContext', () => ({
  useApp: () => ({ user: { id: 'u1' }, pages: mockPages, updatePages: (...a: unknown[]) => mockUpdatePages(...a), saveUser: async () => undefined }),
}));
jest.mock('../../../services/firestoreService', () => ({ getMemorizationItems: () => mockItems() }));
jest.mock('../../../lib/offline/queue', () => ({ currentAccount: () => 'u1', queueChange: (...a: unknown[]) => mockQueue(...a) }));
jest.mock('../../../lib/offline/outbox', () => ({ pendingEntries: () => mockWaiting }));

const entry = { id: DAY, day: DAY, pages: [P, P + 1], verses: [...on, ...next], minutes: null };
const later = (verses: number[]) => ({ id: 'e1', at: 1, op: { kind: 'memorization.mark', day: '2026-11-03', pages: [P + 1], verses, at: 1 } });
/** The ayahs of the entry's second page still memorized after the save. */
const left = () => memorizedAyahs(mockUpdatePages.mock.calls[0][0] as UserPage[]).filter((k) => next.includes(k));
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });

function hook() {
  const onUndoOffer = jest.fn();
  const h = renderHook(() => useMemorizedEntryEdit({ onUndoOffer, onDelete: jest.fn() }));
  return { h, onUndoOffer };
}

beforeEach(() => {
  jest.useFakeTimers();
  mockUpdatePages.mockClear();
  mockQueue.mockClear();
  mockWaiting = [];
  mockItems = async () => [];
});
afterEach(() => jest.useRealTimers());

it('[MEM-15] an add waiting as the sheet opens, and gone to the server by Save, still holds its ayahs', async () => {
  const { h } = hook();
  mockWaiting = [later(next.slice(0, 4))];
  act(() => h.result.current.open(entry));
  // Read before the server had it; gone from the outbox since.
  await flush();
  mockWaiting = [];
  await act(() => h.result.current.sheet.onSave(on, null));
  expect(left()).toEqual(next.slice(0, 4));
});

it('[MEM-15] so does one that joins while the sheet is open', async () => {
  const { h } = hook();
  act(() => h.result.current.open(entry));
  mockWaiting = [later(next.slice(0, 2))];
  await act(() => h.result.current.sheet.onSave(on, null));
  expect(left()).toEqual(next.slice(0, 2));
});

it('[MEM-15] an entry on the server holds its ayahs', async () => {
  mockItems = async () => [{ id: '2026-11-03', day: '2026-11-03', pages: [P + 1], verses: next.slice(0, 3) }, entry];
  const { h } = hook();
  act(() => h.result.current.open(entry));
  await act(() => h.result.current.sheet.onSave(on, null));
  expect(left()).toEqual(next.slice(0, 3));
});

it('[MEM-15] with no answer about the other entries it saves all the same, and the sheet goes', async () => {
  mockItems = () => new Promise(() => undefined);
  const { h, onUndoOffer } = hook();
  act(() => h.result.current.open(entry));
  let done = false;
  act(() => { void h.result.current.sheet.onSave(on, null).then(() => { done = true; }); });
  await flush();
  expect(done).toBe(false);
  await act(async () => { jest.advanceTimersByTime(OTHER_ITEMS_MS); });
  await flush();
  expect(done).toBe(true);
  expect(left()).toEqual([]);
  expect(mockQueue).toHaveBeenCalledTimes(1);
  expect(mockQueue.mock.calls[0][0]).toMatchObject({ kind: 'memorization.edit', id: DAY, day: DAY, add: [], remove: next });
  expect(h.result.current.sheet.entry).toBeNull();
  expect(onUndoOffer).toHaveBeenCalledTimes(1);
});

it('[MEM-15] nothing changed writes nothing and offers no Undo; minutes of none and 0 are the same', async () => {
  const { h, onUndoOffer } = hook();
  act(() => h.result.current.open({ ...entry, minutes: 0 }));
  await act(() => h.result.current.sheet.onSave([...on, ...next], null));
  expect(mockUpdatePages).not.toHaveBeenCalled();
  expect(mockQueue).not.toHaveBeenCalled();
  expect(onUndoOffer).not.toHaveBeenCalled();
  expect(h.result.current.sheet.entry).toBeNull();
});

it('[MEM-15] the minutes alone: the pages aren’t written', async () => {
  const { h } = hook();
  act(() => h.result.current.open(entry));
  await act(() => h.result.current.sheet.onSave([...on, ...next], 25));
  expect(mockUpdatePages).not.toHaveBeenCalled();
  expect(mockQueue.mock.calls[0][0]).toMatchObject({ add: [], remove: [], minutes: 25 });
});
