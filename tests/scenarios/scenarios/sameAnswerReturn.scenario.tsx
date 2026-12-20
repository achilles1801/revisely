// A read that came back the same costs nothing (BEHAVIOUR.md TAB-6). Home and Activity read their data again each time
// they come into view (ACT-15, ACT-27); until Dec 18 2026 every answer was a new object, so each return drew the screen
// again and wrote the saved copy again with nothing changed, on the JS thread a tab tap waits behind (Majd's Android
// phone: "it's still rly slow navigating around the app especially when i click and switch through the tabs").
import React from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { keepSame, sameData, useKeptSame } from '../../../src/lib/sameData';
import { keepMemorizedToday, useMemorizedKept } from '../../../src/lib/memorizing/todayKept';

describe('sameData', () => {
  it('[TAB-6] two answers with the same data are the same, though they are new objects; any change is not', () => {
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

  it('[TAB-6] keepSame keeps the object the screen has for the same data, and takes a changed one', () => {
    const had = [{ id: 'r1', pages: [5] }];
    expect(keepSame(had, [{ id: 'r1', pages: [5] }])).toBe(had);
    const next = [{ id: 'r1', pages: [5, 6] }];
    expect(keepSame(had, next)).toBe(next);
    expect(keepSame<typeof had | null>(null, next)).toBe(next);
  });
});

describe('something made again from another copy of the same answer', () => {
  it('[TAB-6] stays the object it was while the data is the same, so nothing built from it is built again; a change is taken', () => {
    const builds: unknown[] = [];
    function Probe({ answer }: { answer: { list: { id: string; pages: number[] }[] } }) {
      // As the Activity tab: the server's answer after the phone's kept copy, laid out again each time.
      const shown = useKeptSame(React.useMemo(() => ({ list: answer.list.map((i) => ({ ...i })) }), [answer]));
      React.useMemo(() => builds.push(shown), [shown]);
      return null;
    }
    const first = { list: [{ id: 'r1', pages: [5, 6] }] };
    const screen = render(<Probe answer={first} />);
    expect(builds).toHaveLength(1);
    // Another object, the same data: three times over.
    for (let i = 0; i < 3; i++) screen.rerender(<Probe answer={{ list: [{ id: 'r1', pages: [5, 6] }] }} />);
    expect(builds).toHaveLength(1);
    // A page more: built once, from the new data.
    screen.rerender(<Probe answer={{ list: [{ id: 'r1', pages: [5, 6, 7] }] }} />);
    expect(builds).toHaveLength(2);
    expect(builds[1]).toEqual({ list: [{ id: 'r1', pages: [5, 6, 7] }] });
    // And back to what it was first: a change again, not the object kept from before.
    screen.rerender(<Probe answer={{ list: [{ id: 'r1', pages: [5, 6] }] }} />);
    expect(builds).toHaveLength(3);
    expect(builds[2]).toEqual(first);
  });
});

describe('today’s memorizing on Home', () => {
  it('[TAB-6] the same answer on each return to Home draws nothing and writes nothing; a change does both', async () => {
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
