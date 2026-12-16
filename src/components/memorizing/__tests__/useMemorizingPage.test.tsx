// What was listened to on the memorizing page goes with its session (BEHAVIOUR.md MEM-19, Revisely Dev): counted while it plays,
// and to the end when the page is left, or marked, with it still playing.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { ayahsOnPage } from '../../../lib/ayahKeys';

const mockEnded: { listenedMs: number; reciter: string | null; ayahs: number[] }[] = [];
jest.mock('../../../lib/memorizing/sessionStore', () => ({
  keepDraft: jest.fn(async () => undefined),
  dropSession: jest.fn(async () => undefined),
  endSession: jest.fn(async (_uid: string, draft: any, ayahs: number[]) => {
    mockEnded.push({ listenedMs: draft.listenedMs, reciter: draft.reciter, ayahs: [...ayahs] });
    return null;
  }),
}));
jest.mock('../../../lib/memorizing/timed', () => ({ memorizingPageOpened: () => () => undefined, onTimedHeld: () => () => undefined }));
jest.mock('../../../lib/memorizing/mark', () => ({
  markAyahs: jest.fn(async (ayahs: number[], deps: any) => {
    await deps.end(ayahs, []);
    return { ayahs: new Set(ayahs), undo: async () => undefined };
  }),
}));
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ user: { id: 'u1' }, pages: [], updatePages: jest.fn(), saveUser: jest.fn() }) }));
jest.mock('../../../context/ReadingTimerContext', () => ({ useReadingTimer: () => ({ timer: null, finish: jest.fn() }) }));
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'crimson'), theme: {}, isDark: true }) };
});
jest.mock('../../activity/MemorizedPagePicker', () => ({ MemorizedPagePicker: () => null }));
jest.mock('../../revision/UndoToast', () => ({ UndoToast: () => null }));
// Its actions, as buttons.
jest.mock('../../v2/ActionSheet', () => {
  const { Text } = jest.requireActual('react-native');
  const R = jest.requireActual('react');
  return { ActionSheet: ({ actions }: any) => R.createElement(R.Fragment, null, actions.map((a: any) => R.createElement(Text, { key: a.key, onPress: a.onPress, testID: `how-${a.key}` }, a.label))) };
});

import { useMemorizingPage } from '../useMemorizingPage';

const MIN = 60_000;
let now = 0;
function Page(props: { listening: boolean; reciter?: string | null; busy?: boolean; page?: number }) {
  const m = useMemorizingPage({ on: true, page: props.page ?? 21, day: '2026-11-30', busy: props.busy ?? false, focused: true, listening: props.listening, reciter: props.reciter ?? 'husary:murattal', onLeave: () => undefined, bottomInset: 0 });
  return <>{m?.sheets}</>;
}
const after = (minutes: number) => {
  now += minutes * MIN;
};

beforeEach(() => {
  mockEnded.length = 0;
  now = 1_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: () => undefined }) as never);
});
afterEach(() => jest.restoreAllMocks());

describe('[MEM-19] listening', () => {
  it('counts only while it plays', () => {
    const { rerender, unmount } = render(<Page listening={false} />);
    after(3);
    rerender(<Page listening />);
    after(4);
    rerender(<Page listening={false} />);
    after(5);
    rerender(<Page listening />);
    after(2);
    rerender(<Page listening={false} />);
    after(1);
    unmount();
    expect(mockEnded).toEqual([{ listenedMs: 6 * MIN, reciter: 'husary:murattal', ayahs: [] }]);
  });
  it('left while it plays, it counts to the end', () => {
    const { rerender, unmount } = render(<Page listening={false} />);
    rerender(<Page listening />);
    after(6);
    unmount();
    expect(mockEnded).toEqual([{ listenedMs: 6 * MIN, reciter: 'husary:murattal', ayahs: [] }]);
  });
  it('marked while it plays, it counts to the mark', async () => {
    render(<Page listening />);
    after(6);
    await act(async () => void fireEvent.press(screen.getByTestId('how-whole')));
    expect(mockEnded).toEqual([{ listenedMs: 6 * MIN, reciter: 'husary:murattal', ayahs: ayahsOnPage(21) }]);
  });
  it('marked with a recording on, what plays on is the next session’s, and none of it counts twice', async () => {
    const { unmount } = render(<Page listening busy />);
    after(6);
    await act(async () => void fireEvent.press(screen.getByTestId('how-whole')));
    after(3);
    unmount();
    expect(mockEnded.map((e) => e.listenedMs)).toEqual([6 * MIN, 3 * MIN]);
  });
  it('another reciter is whose it ends on; none played is none', () => {
    const { rerender, unmount } = render(<Page listening reciter="husary:murattal" />);
    after(2);
    rerender(<Page listening reciter="minshawi:murattal" />);
    after(3);
    unmount();
    expect(mockEnded).toEqual([{ listenedMs: 5 * MIN, reciter: 'minshawi:murattal', ayahs: [] }]);
    mockEnded.length = 0;
    const second = render(<Page listening={false} />);
    after(5);
    second.unmount();
    expect(mockEnded).toEqual([{ listenedMs: 0, reciter: null, ayahs: [] }]);
  });
});
