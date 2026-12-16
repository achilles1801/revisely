// What Revised elsewhere offers waits for the day's own log (BEHAVIOUR.md ACT-5), in both of its sheets, and is never stuck.
import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
const mockPages = [1, 2, 3].map((pageNumber) => ({ pageNumber, status: 'memorized' }));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ user: { id: 'u' }, pages: mockPages, refreshPageStates: async () => undefined }) }));
const mockRead = jest.fn();
jest.mock('../../../services/firestoreService', () => ({ getActivityItemsForDay: (...a: unknown[]) => mockRead(...a) }));

import { READ_UNSEEN_MS, READ_WAIT_MS, useDayRead } from '../useDayItems';
import { RevisedElsewhereSheet } from '../RevisedElsewhereSheet';
import { RevisedPickerSheet } from '../RevisedPickerSheet';

const DAY = '2026-11-03';
const EMPTY = { revisions: [], memorized: [], reads: [], doneAhead: [] };
const by = (pages: number[]) => ({ ...EMPTY, revisions: [{ id: 'manual-1', day: DAY, countsFor: DAY, pages, skipped: [], assigned: [], minutes: null }] });
const LOGS = [{ id: DAY, date: DAY, assignedPages: [1, 2, 3], pagesRevised: [3], pagesSkipped: [1, 2] }] as never;
const never = () => new Promise<never>(() => undefined);
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('[ACT-5] the day’s read', () => {
  const open = () => renderHook(({ on }: { on: boolean }) => useDayRead(DAY, on), { initialProps: { on: true } });

  it('a quick one is done with nothing seen of it; the next opening waits for its own, from its first frame', async () => {
    mockRead.mockResolvedValueOnce(by([1])).mockImplementation(never);
    const r = open();
    expect(r.result.current).toMatchObject({ ready: false, slow: false });
    await pass(10);
    expect(r.result.current).toMatchObject({ ready: true, slow: false, items: by([1]) });
    // Closing, it stays as it was.
    r.rerender({ on: false });
    expect(r.result.current.ready).toBe(true);
    r.rerender({ on: true });
    expect(r.result.current).toMatchObject({ ready: false, slow: false });
  });

  it('slow only past a moment, and over after a few seconds; what comes later is taken', async () => {
    let come: (v: unknown) => void = () => undefined;
    mockRead.mockImplementation(() => new Promise((done) => (come = done)));
    const r = open();
    await pass(READ_UNSEEN_MS - 10);
    expect(r.result.current.slow).toBe(false);
    await pass(20);
    expect(r.result.current).toMatchObject({ ready: false, slow: true });
    await pass(READ_WAIT_MS);
    expect(r.result.current).toMatchObject({ ready: true, items: null });
    await act(async () => come(by([2])));
    expect(r.result.current.items).toEqual(by([2]));
  });

  it('one that fails, and offline with nothing kept (an empty answer), end it at once', async () => {
    for (const answer of [() => Promise.reject(new Error('unavailable')), () => Promise.resolve(EMPTY)]) {
      mockRead.mockImplementation(answer);
      const r = open();
      await pass(10);
      expect(r.result.current).toMatchObject({ ready: true, items: EMPTY });
      r.unmount();
    }
  });
});

describe.each([
  ['Revised elsewhere', RevisedElsewhereSheet],
  ['Revisely Dev’s search and juz grid', RevisedPickerSheet],
] as const)('[ACT-5] %s', (_name, Sheet) => {
  const open = async () => {
    render(<Sheet visible onClose={() => undefined} day={DAY} dayName="today" logs={LOGS} />);
    await pass(1);
  };
  const body = () => screen.queryByTestId('add-revised-body', { includeHiddenElements: true });
  const reading = () => screen.queryByTestId('add-revised-reading', { includeHiddenElements: true });
  const off = () => screen.getByTestId('add-revised-add', { includeHiddenElements: true }).props.accessibilityState?.disabled === true;

  it('offers nothing while the day is read, with no spinner for a moment, then the list', async () => {
    let come: (v: unknown) => void = () => undefined;
    mockRead.mockImplementation(() => new Promise((done) => (come = done)));
    await open();
    expect([body(), reading(), off()]).toEqual([null, null, true]);
    await pass(READ_UNSEEN_MS + 50);
    expect(body()).toBeNull();
    expect(reading()).not.toBeNull();
    await act(async () => come(by([1])));
    expect(body()).not.toBeNull();
    expect(reading()).toBeNull();
  });

  it.each([
    ['fails', () => Promise.reject(new Error('unavailable')), 10],
    ['never ends', never, READ_WAIT_MS + 10],
    ['is offline with nothing kept', () => Promise.resolve(EMPTY), 10],
  ] as const)('a read that %s: the list, as before', async (_how, answer, after) => {
    mockRead.mockImplementation(answer);
    await open();
    await pass(after);
    expect(body()).not.toBeNull();
    // Its ticked pages can be added; the grid starts with nothing chosen.
    if (Sheet === RevisedElsewhereSheet) expect(off()).toBe(false);
  });
});
