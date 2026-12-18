// What Activity kept from its last reads, per account (ACT-36).
import React from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { activityKept, askActivity, forgetActivity, itemsToDraw, keepActivity, keepItems, keptItemsFrom, resetActivityKeptForTests, useActivityKept, type ActivityItemsData } from '../activityKept';

const data: ActivityItemsData = {
  revisions: [
    { id: 'a', day: '2026-08-01', countsFor: '2026-08-01', pages: [1], skipped: [], assigned: [1], minutes: null, occurredAt: null },
    { id: 'b', day: '2026-11-24', countsFor: '2026-11-24', pages: [2, 3], skipped: [], assigned: [2, 3], minutes: 10, occurredAt: 1 },
  ],
  memorized: [],
  reads: [],
};

beforeEach(() => resetActivityKeptForTests());

it('[ACT-36] the kept copy is there on the first render, for this account only', () => {
  resetActivityKeptForTests({ uid: 'u1', parts: { readings: [], journal: [] } });
  const seen: unknown[] = [];
  function Probe({ uid }: { uid: string }) {
    seen.push(useActivityKept(uid));
    return null;
  }
  render(<Probe uid="u1" />);
  expect(seen[0]).toEqual({ readings: [], journal: [] });
  render(<Probe uid="u2" />);
  expect(seen[1]).toBeNull();
});

it('[ACT-36] the kept items serve a range they reach back to, cut to it; not one they don’t', () => {
  keepActivity(askActivity('u1'), 'items', { from: '2026-07-01', to: '2026-11-24', data });
  const k = activityKept('u1');
  expect(keptItemsFrom(k, '2026-09-01')?.revisions.map((r) => r.id)).toEqual(['b']);
  expect(keptItemsFrom(k, '2026-06-01')).toBeNull();
});

it('[ACT-36] a shorter read never makes the phone forget a longer one, and its own days are replaced', () => {
  keepItems(askActivity('u1'), { from: '2025-11-24', to: '2026-11-24', data });
  const fresh = { ...data.revisions[1], id: 'b2', pages: [2, 3, 4] };
  keepItems(askActivity('u1'), { from: '2026-09-01', to: '2026-11-25', data: { revisions: [fresh], memorized: [], reads: [] } });
  expect(activityKept('u1')?.items).toMatchObject({ from: '2025-11-24', to: '2026-11-25' });
  expect(activityKept('u1')?.items?.data.revisions.map((r) => r.id)).toEqual(['a', 'b2']);
  // One taken away on the server goes from the kept copy too, within the days read.
  keepItems(askActivity('u1'), { from: '2026-09-01', to: '2026-11-25', data: { revisions: [], memorized: [], reads: [] } });
  expect(activityKept('u1')?.items?.data.revisions.map((r) => r.id)).toEqual(['a']);
});

it('[ACT-36] copies with days between them that neither read are never joined', () => {
  keepItems(askActivity('u1'), { from: '2026-01-01', to: '2026-05-01', data });
  keepItems(askActivity('u1'), { from: '2026-09-01', to: '2026-11-25', data });
  expect(activityKept('u1')?.items?.from).toBe('2026-09-01');
  // Days that touch are: 31 August is kept, 1 September on is read.
  keepItems(askActivity('u2'), { from: '2026-01-01', to: '2026-08-31', data });
  keepItems(askActivity('u2'), { from: '2026-09-01', to: '2026-11-25', data });
  expect(activityKept('u2')?.items?.from).toBe('2026-01-01');
});

it('[ACT-36] items are drawn only from a copy that reaches back: the first need any copy meets, and none is none, never empty items', () => {
  const read = { from: '2026-08-26', to: '2026-11-24', data };
  const year = { from: '2025-11-19', to: '2026-11-24', data };
  expect(itemsToDraw([null, undefined], ['2026-08-26'])).toBeNull();
  expect(itemsToDraw([read], ['2025-11-19'])).toBeNull();
  expect(itemsToDraw([read, year], ['2025-11-19'])?.from).toBe('2025-11-19');
  // Consistency: a year for its cycles, 90 days for the rest of the page.
  expect(itemsToDraw([read, null], ['2025-11-19', '2026-08-26'])).toEqual({ from: '2026-08-26', data: { ...data, revisions: [data.revisions[1]] } });
});

describe('[ACT-36] forgetting an account’s copy', () => {
  const PARTS = ['readings', 'journal', 'items', 'year'];
  const stored = async (uid: string) => {
    const rows = await AsyncStorage.multiGet(PARTS.map((p) => `@revisely_activity_kept:v1:${uid}:${p}`));
    return rows.filter(([, v]) => v != null).map(([k]) => k.split(':').pop());
  };
  const last = () => AsyncStorage.getItem('@revisely_activity_kept:v1:last');
  const keepAll = (uid: string) => {
    keepActivity(askActivity(uid), 'readings', []);
    keepActivity(askActivity(uid), 'journal', []);
    keepItems(askActivity(uid), { from: '2026-01-01', to: '2026-11-25', data });
    keepActivity(askActivity(uid), 'year', { from: '2025-11-25', list: [] });
  };
  beforeEach(() => AsyncStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  it('its four parts and whose is read at the next start go, with what is on screen, and nobody else’s', async () => {
    keepAll('other');
    keepAll('u1');
    const seen: unknown[] = [];
    function Probe() {
      seen.push(useActivityKept('u1'));
      return null;
    }
    render(<Probe />);
    expect(seen.pop()).not.toBeNull();
    await act(() => forgetActivity('u1'));
    expect(seen.pop()).toBeNull();
    expect(activityKept('u1')).toBeNull();
    expect(await stored('u1')).toEqual([]);
    expect(await last()).toBeNull();
    expect(await stored('other')).toEqual(PARTS);
  });

  it('another account’s next start is left as it is', async () => {
    keepAll('u1');
    keepAll('other');
    await forgetActivity('u1');
    expect(await last()).toBe('other');
    expect(activityKept('other')).not.toBeNull();
  });

  it('an answer asked for before never puts it back; one asked for after is kept', async () => {
    const before = askActivity('u1');
    const gone = forgetActivity('u1');
    keepActivity(before, 'journal', []);
    keepItems(before, { from: '2026-01-01', to: '2026-11-25', data });
    await gone;
    keepActivity(before, 'readings', []);
    expect(activityKept('u1')).toBeNull();
    expect(await stored('u1')).toEqual([]);
    expect(await last()).toBeNull();
    // It signs in here again.
    keepActivity(askActivity('u1'), 'readings', []);
    expect(activityKept('u1')).toEqual({ readings: [] });
  });

  it('a write still on its way when it is forgotten doesn’t land after', async () => {
    const set = AsyncStorage.multiSet;
    let land: () => void = () => undefined;
    jest.spyOn(AsyncStorage, 'multiSet').mockImplementationOnce(async (rows) => {
      await new Promise<void>((r) => (land = r));
      await set(rows);
    });
    keepActivity(askActivity('u1'), 'journal', []);
    await Promise.resolve();
    const gone = forgetActivity('u1');
    await new Promise((r) => setTimeout(r, 20));
    land();
    await gone;
    expect(await stored('u1')).toEqual([]);
    expect(await last()).toBeNull();
  });

  it('a phone that can’t remove it says so and never throws', async () => {
    keepAll('u1');
    jest.spyOn(AsyncStorage, 'multiRemove').mockRejectedValueOnce(new Error('full'));
    await expect(forgetActivity('u1')).resolves.toBeUndefined();
    expect(activityKept('u1')).toBeNull();
  });
});

// Activity reads everything again each time it comes into view (ACT-27): the same answer is the copy already kept.
it('[TAB-6] the same answer again is the copy already kept: the same object, and nothing written to the phone', async () => {
  await act(async () => {});
  const multiSet = jest.spyOn(AsyncStorage, 'multiSet');
  multiSet.mockClear();
  const fresh = () => ({ from: '2026-07-01', to: '2026-11-24', data: JSON.parse(JSON.stringify(data)) as ActivityItemsData });
  keepItems(askActivity('u1'), fresh());
  keepActivity(askActivity('u1'), 'readings', []);
  await act(async () => {});
  const had = activityKept('u1');
  const writes = multiSet.mock.calls.length;
  expect(writes).toBe(2);
  // Activity shown three more times, nothing new on the server.
  for (let i = 0; i < 3; i++) {
    keepItems(askActivity('u1'), fresh());
    keepActivity(askActivity('u1'), 'readings', []);
  }
  await act(async () => {});
  expect(multiSet.mock.calls.length).toBe(writes);
  expect(activityKept('u1')?.items).toBe(had?.items);
  expect(activityKept('u1')?.readings).toBe(had?.readings);
  // A change is kept and written, and so is the same answer for another account.
  const changed = fresh();
  changed.data.revisions[1].pages = [2, 3, 4];
  keepItems(askActivity('u1'), changed);
  await act(async () => {});
  expect(multiSet.mock.calls.length).toBe(writes + 1);
  expect(activityKept('u1')?.items?.data.revisions[1].pages).toEqual([2, 3, 4]);
  keepItems(askActivity('u2'), fresh());
  await act(async () => {});
  expect(multiSet.mock.calls.length).toBe(writes + 2);
  multiSet.mockRestore();
});

it('[TAB-6] after its copy is forgotten, the same answer is kept and written again', async () => {
  await act(async () => {});
  const multiSet = jest.spyOn(AsyncStorage, 'multiSet');
  multiSet.mockClear();
  keepActivity(askActivity('u1'), 'journal', []);
  await forgetActivity('u1');
  expect(activityKept('u1')).toBeNull();
  keepActivity(askActivity('u1'), 'journal', []);
  await act(async () => {});
  expect(multiSet.mock.calls.length).toBe(2);
  expect(activityKept('u1')?.journal).toEqual([]);
  multiSet.mockRestore();
});
