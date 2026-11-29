// What Activity kept from its last reads, per account (ACT-36).
import React from 'react';
import { render } from '@testing-library/react-native';
import { activityKept, itemsToDraw, keepActivity, keepItems, keptItemsFrom, resetActivityKeptForTests, useActivityKept, type ActivityItemsData } from '../activityKept';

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
  keepActivity('u1', 'items', { from: '2026-07-01', to: '2026-11-24', data });
  const k = activityKept('u1');
  expect(keptItemsFrom(k, '2026-09-01')?.revisions.map((r) => r.id)).toEqual(['b']);
  expect(keptItemsFrom(k, '2026-06-01')).toBeNull();
});

it('[ACT-36] a shorter read never makes the phone forget a longer one, and its own days are replaced', () => {
  keepItems('u1', { from: '2025-11-24', to: '2026-11-24', data });
  const fresh = { ...data.revisions[1], id: 'b2', pages: [2, 3, 4] };
  keepItems('u1', { from: '2026-09-01', to: '2026-11-25', data: { revisions: [fresh], memorized: [], reads: [] } });
  expect(activityKept('u1')?.items).toMatchObject({ from: '2025-11-24', to: '2026-11-25' });
  expect(activityKept('u1')?.items?.data.revisions.map((r) => r.id)).toEqual(['a', 'b2']);
  // One taken away on the server goes from the kept copy too, within the days read.
  keepItems('u1', { from: '2026-09-01', to: '2026-11-25', data: { revisions: [], memorized: [], reads: [] } });
  expect(activityKept('u1')?.items?.data.revisions.map((r) => r.id)).toEqual(['a']);
});

it('[ACT-36] copies with days between them that neither read are never joined', () => {
  keepItems('u1', { from: '2026-01-01', to: '2026-05-01', data });
  keepItems('u1', { from: '2026-09-01', to: '2026-11-25', data });
  expect(activityKept('u1')?.items?.from).toBe('2026-09-01');
  // Days that touch are: 31 August is kept, 1 September on is read.
  keepItems('u2', { from: '2026-01-01', to: '2026-08-31', data });
  keepItems('u2', { from: '2026-09-01', to: '2026-11-25', data });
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
