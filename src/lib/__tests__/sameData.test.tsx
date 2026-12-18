// A read that came back the same keeps the copy the screen has (TAB-5): lib/sameData, and today's memorizing copy on Home.
import React from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { keepSame, sameData } from '../sameData';
import { keepMemorizedToday, useMemorizedKept } from '../memorizing/todayKept';

describe('sameData', () => {
  it('[TAB-5] two answers with the same data are the same, though they are new objects; any change is not', () => {
    const answer = () => ({ from: '2026-01-01', list: [{ id: 'a', day: '2026-01-02', pages: [1, 2], minutes: null }], sessions: null });
    expect(sameData(answer(), answer())).toBe(true);
    expect(sameData([], [])).toBe(true);
    expect(sameData(null, null)).toBe(true);
    expect(sameData(null, [])).toBe(false);
    expect(sameData(answer(), { ...answer(), from: '2026-01-02' })).toBe(false);
    const more = answer();
    more.list[0].pages.push(3);
    expect(sameData(answer(), more)).toBe(false);
    expect(sameData([1, 2], [2, 1])).toBe(false);
  });

  it('[TAB-5] keepSame keeps the object the screen has for the same data, and takes a changed one', () => {
    const had = [{ id: 'r1', pages: [5] }];
    expect(keepSame(had, [{ id: 'r1', pages: [5] }])).toBe(had);
    const next = [{ id: 'r1', pages: [5, 6] }];
    expect(keepSame(had, next)).toBe(next);
    expect(keepSame<typeof had | null>(null, next)).toBe(next);
  });
});

describe('today’s memorizing on Home', () => {
  it('[TAB-5] the same answer on each return to Home draws nothing and writes nothing; a change does both', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear();
    let renders = 0;
    function Probe() {
      renders++;
      useMemorizedKept('u1', '2026-12-18');
      return null;
    }
    render(<Probe />);
    await act(async () => {});
    const item = () => ({ id: 'm1', day: '2026-12-18', pages: [582], verses: [1, 2, 3] });
    act(() => keepMemorizedToday('u1', '2026-12-18', { items: [item()], sessions: [] } as never));
    await act(async () => {});
    const [drawn, written] = [renders, setItem.mock.calls.length];
    // Home shown three more times, nothing new.
    for (let i = 0; i < 3; i++) act(() => keepMemorizedToday('u1', '2026-12-18', { items: [item()], sessions: [] } as never));
    await act(async () => {});
    expect(renders).toBe(drawn);
    expect(setItem.mock.calls.length).toBe(written);
    // Another ayah memorized.
    act(() => keepMemorizedToday('u1', '2026-12-18', { items: [{ ...item(), verses: [1, 2, 3, 4] }], sessions: [] } as never));
    await act(async () => {});
    expect(renders).toBe(drawn + 1);
    expect(setItem.mock.calls.length).toBe(written + 1);
    setItem.mockRestore();
  });
});
