// The memorizing streak on Home and on Memorization's page at once (BEHAVIOUR.md MEM-18, Revisely Dev): they can read different days for
// a moment (one read since another phone marked something, the other not), and neither undoes what the other keeps.
import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../../services/firestoreService', () => ({
  getMemorizationsBetween: jest.fn(async () => []),
  getMemorizingSessionsBetween: jest.fn(async () => []),
  getMemorizationsBefore: jest.fn(async () => []),
}));
jest.mock('../../lib/release/memorizing', () => ({ memorizingEnabled: () => true }));

import { resetStreakKeptForTests } from '../../lib/memorizing/streakKept';
import type { MemorizingPrefs } from '../../lib/memorizing/prefs';
import { useMemorizingStreak } from '../useMemorizingStreak';

const PREFS: MemorizingPrefs = { goal: { kind: 'pages', n: 0.5 }, rest: [], hidden: false, pausedOn: null, past: [] };
const NONE: ReadonlySet<string> = new Set();
const days = (...d: number[]) => new Set(d.map((n) => `2026-11-${String(n).padStart(2, '0')}`));
let renders = 0;
function Screen({ id, marked }: { id: string; marked: ReadonlySet<string> }) {
  renders += 1;
  const now = useMemorizingStreak({
    uid: 'u',
    today: '2026-11-28',
    prefs: PREFS,
    marked,
    worked: NONE,
    from: '2025-10-24',
    ready: true,
  });
  return <Text testID={id}>{`${now?.streak?.days} ${now?.streak?.longest}`}</Text>;
}
const text = (id: string) => screen.getByTestId(id).props.children;

beforeEach(async () => {
  await AsyncStorage.clear();
  resetStreakKeptForTests();
  renders = 0;
});

it('[MEM-18] two screens that read different days each say their own, and settle', async () => {
  const [home, page] = [days(25, 26, 27), days(25, 26, 27, 28)];
  const ui = (a: ReadonlySet<string>, b: ReadonlySet<string>) => (
    <>
      <Screen id="home" marked={a} />
      <Screen id="page" marked={b} />
    </>
  );
  const { rerender } = render(ui(home, page));
  await act(async () => {});
  expect([text('home'), text('page')]).toEqual(['3 3', '4 4']);
  expect(renders).toBeLessThan(20);
  rerender(ui(page, page));
  await act(async () => {});
  expect([text('home'), text('page')]).toEqual(['4 4', '4 4']);
});
