// Home coming back into view (BEHAVIOUR.md TAB-5). Home reads its history again each time it is shown and shares it
// (lib/activityHistory): Revo builds its whole context from the shared copy, and the account's journey reads it too.
// Until Dec 18 2026 every read shared a new copy, the same or not, and Revo built its context again: about 190 ms of the
// JavaScript thread on each tap of the Home tab on CI's Android emulator (React's profiling renderer), while the tabs slid
// (Majd: "it's still rly slow navigating around the app especially when i click and switch through the tabs").
import React from 'react';
import { Text } from 'react-native';
import { act, cleanup, render, screen } from '@testing-library/react-native';
import { shareActivityHistory, useSharedActivityHistory } from '../../../src/lib/activityHistory';
import type { HistoryItem } from '../../../src/lib/streakFromItems';

const UID = 'reader-1';
const DAY = '2026-12-18';
const read = (): HistoryItem[] => [
  { id: '2026-12-17', day: '2026-12-17', countsFor: '2026-12-17', pages: [1, 2, 3], assigned: [1, 2, 3], occurredAt: 1797500000000 },
  { id: 'manual-a', day: '2026-12-18', countsFor: '2026-12-18', pages: [50], assigned: [], occurredAt: 1797580000000 },
];

const renders = { n: 0 };
function Reader() {
  const history = useSharedActivityHistory(UID, DAY);
  renders.n++;
  return <Text testID="pages">{(history ?? []).flatMap((x) => x.pages).join(',')}</Text>;
}

afterEach(cleanup);

it('[TAB-5] Home shown again with the same history: nothing that reads it renders again; a change still shows', () => {
  act(() => shareActivityHistory(UID, DAY, read()));
  render(<Reader />);
  expect(screen.getByTestId('pages').props.children).toBe('1,2,3,50');
  const before = renders.n;

  // Home is shown again and reads the same items: a new copy, equal.
  act(() => shareActivityHistory(UID, DAY, read()));
  act(() => shareActivityHistory(UID, DAY, read()));
  expect(renders.n).toBe(before);

  // A page added by hand meanwhile (ACT-15): it shows.
  const added = read();
  added[1] = { ...added[1], pages: [50, 51] };
  act(() => shareActivityHistory(UID, DAY, added));
  expect(screen.getByTestId('pages').props.children).toBe('1,2,3,50,51');
  expect(renders.n).toBeGreaterThan(before);
});
