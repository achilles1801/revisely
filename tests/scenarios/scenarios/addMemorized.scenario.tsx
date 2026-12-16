// The Memorized add sheet (ACT-5) as 1.0.5 ships it: chosen on the real page (MEM-8), with optional minutes. Add marks those
// ayahs memorized and records a Memorized item for the day: the same two writes the composer makes. From a sitting it keeps to
// the pages the sitting held (MEM-5). (Before 1.0.5 the store app chose with From and To wheels; no app shows them now.)
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AddMemorizedSheet } from '../../../src/components/activity/AddMemorizedSheet';
import { ayahRects } from '../../../src/lib/ayahBounds';
import { ayahOf, ayahsOnPage, suraOf } from '../../../src/lib/ayahKeys';
import { queueChange } from '../../../src/lib/offline/queue';
import { fitPage } from '../../../src/lib/pageFit';
import { plainText } from '../../../src/lib/passages';

const mockUpdatePages = jest.fn(async (..._args: unknown[]) => undefined);
// Pages 1 to 3 memorized, with no day: where they left off goes round to the Qur'an's first ayah to go, on page 4.
const mockPages = Array.from({ length: 604 }, (_, i) => ({ pageNumber: i + 1, status: i < 3 ? 'memorized' : 'not_memorized', dateMemorized: null }));

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../src/context/AppContext', () => ({
  useApp: () => ({ user: { id: 'u1' }, pages: mockPages, updatePages: (...a: unknown[]) => mockUpdatePages(...a) }),
}));
jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }) }),
}));
jest.mock('../../../src/lib/offline/queue', () => ({ queueChange: jest.fn(async () => undefined), currentAccount: () => null }));
jest.mock('../../../src/services/firestoreService', () => ({ getReadingSessionsForDay: jest.fn(async () => []) }));
jest.mock('../../../src/components/memorization/RangePickerSheet', () => ({ RangePickerSheet: () => null }));
jest.mock('../../../src/lib/pageCache', () => ({
  getCachedPageUri: () => 'file:///page.png',
  cachePage: async () => 'file:///page.png',
}));
jest.mock('../../../src/components/reciteMemory/TakeRows', () => ({
  useQuranWordsWhen: () => jest.requireActual('../../../src/lib/recite/__fixtures__/quranWords').quranWords(),
}));
type MockAction = { label: string; onPress: () => void; disabled?: boolean; testID?: string };
jest.mock('../../../src/components/v2/Sheet', () => {
  const React = require('react');
  const { Pressable, Text, View } = require('react-native');
  return {
    Sheet: ({ visible, children, left, right, testID, onHidden }: { visible: boolean; children: React.ReactNode; left?: MockAction; right?: MockAction; testID?: string; onHidden?: () => void }) => {
      const was = React.useRef(visible);
      React.useEffect(() => {
        if (was.current && !visible) onHidden?.();
        was.current = visible;
      }, [visible, onHidden]);
      return visible
        ? React.createElement(
            View,
            null,
            left ? React.createElement(Pressable, { testID: `${testID}-cancel`, onPress: left.onPress }, React.createElement(Text, null, left.label)) : null,
            children,
            right ? React.createElement(Pressable, { testID: right.testID, disabled: right.disabled, onPress: right.onPress }, React.createElement(Text, null, right.label)) : null,
          )
        : null;
    },
  };
});

const AREA = { width: 300, height: 500 };
const AL_MULK = (n: number) => 67000 + n;

async function flush() {
  for (let i = 0; i < 5; i++) await act(async () => { await Promise.resolve(); });
}

function flatText(el: { props: { children?: unknown } }): string {
  const walk = (c: unknown): string => (typeof c === 'string' || typeof c === 'number' ? String(c) : Array.isArray(c) ? c.map(walk).join('') : c && typeof c === 'object' && 'props' in (c as object) ? walk((c as { props: { children?: unknown } }).props.children) : '');
  return plainText(walk(el.props.children));
}

/** Opens the picker (MEM-8) and gives its page area a size: from Choose with nothing chosen, else from a page of the choice. */
async function openPicker(screen: ReturnType<typeof render>, from = 'add-memorized-choose') {
  fireEvent.press(screen.getByTestId(from));
  await flush();
  const nodes = screen.UNSAFE_root.findAll((n: { props: Record<string, any> }) => typeof n.props.onLayout === 'function' && n.props.style?.alignSelf === 'stretch');
  act(() => nodes[0].props.onLayout({ nativeEvent: { layout: AREA } }));
  await flush();
}

/** A tap on an ayah on the drawn page. */
function tapAyah(screen: ReturnType<typeof render>, page: number, key: number) {
  const size = fitPage(AREA.width, AREA.height);
  const r = ayahRects(page, suraOf(key), ayahOf(key))[0];
  fireEvent.press(screen.getByTestId('memorized-picker-page'), {
    nativeEvent: { locationX: ((r.x0 + r.x1) / 2) * size.scale, locationY: ((r.y0 + r.y1) / 2) * size.scale },
  });
}

/** Whole page on the page shown, then the next page, `n` pages in all; then Done. */
async function wholePages(screen: ReturnType<typeof render>, n: number) {
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      fireEvent.press(screen.getByTestId('memorized-picker-next'));
      await flush();
    }
    fireEvent.press(screen.getByTestId('memorized-picker-whole'));
  }
  fireEvent.press(screen.getByTestId('memorized-picker-done'));
  await flush();
}

const addOn = (screen: ReturnType<typeof render>) => screen.getByTestId('add-memorized-add').props.accessibilityState?.disabled !== true && !screen.getByTestId('add-memorized-add').props.disabled;

describe('Memorized add sheet (ACT-5)', () => {
  beforeEach(() => {
    (queueChange as unknown as jest.Mock).mockClear();
    mockUpdatePages.mockClear();
  });

  it('[ACT-5] [MEM-8] marks the pages memorized and records a Memorized item for the day', async () => {
    const screen = render(<AddMemorizedSheet visible onClose={jest.fn()} day="2026-11-03" />);
    await flush();
    // Chosen on the page: no From and To wheels.
    expect(screen.queryByTestId('add-memorized-from')).toBeNull();
    await openPicker(screen);
    await wholePages(screen, 2);
    expect(screen.getByTestId('add-memorized-preview-4')).toBeTruthy();
    expect(screen.getByTestId('add-memorized-preview-5')).toBeTruthy();
    fireEvent.press(screen.getByTestId('add-memorized-add'));
    await flush();
    const ayahs = [...ayahsOnPage(4), ...ayahsOnPage(5)];
    expect(queueChange).toHaveBeenCalledTimes(1);
    expect(queueChange).toHaveBeenCalledWith({ kind: 'memorization.mark', day: '2026-11-03', pages: [4, 5], verses: ayahs, at: expect.any(Number) });
    const [changed, numbers] = mockUpdatePages.mock.calls[0] as unknown as [{ pageNumber: number; status: string }[], number[]];
    expect(numbers).toEqual([4, 5]);
    expect(changed.filter((p) => p.pageNumber === 4 || p.pageNumber === 5).every((p) => p.status === 'memorized')).toBe(true);
    // Nothing else changes.
    expect(changed.filter((p) => p.status === 'memorized').map((p) => p.pageNumber)).toEqual([1, 2, 3, 4, 5]);
  });

  it('[ACT-5] [MEM-8] what is already memorized is never added again: a memorized page gives nothing to add, and nothing is written', async () => {
    const screen = render(<AddMemorizedSheet visible onClose={jest.fn()} day="2026-11-03" />);
    await flush();
    await openPicker(screen);
    // Back on page 3, all memorized: it says so, and offers nothing to take.
    fireEvent.press(screen.getByTestId('memorized-picker-prev'));
    await flush();
    expect(flatText(screen.getByTestId('memorized-picker-where'))).toMatch(/^2nd page of/);
    expect(flatText(screen.getByTestId('memorized-picker-headline'))).toBe('This page is already memorized');
    expect(screen.queryByTestId('memorized-picker-whole')).toBeNull();
    fireEvent.press(screen.getByTestId('memorized-picker-done'));
    await flush();
    expect(addOn(screen)).toBe(false);
    fireEvent.press(screen.getByTestId('add-memorized-add'));
    await flush();
    expect(queueChange).not.toHaveBeenCalled();
    expect(mockUpdatePages).not.toHaveBeenCalled();
  });

  it('[ACT-5] minutes typed go with the day’s Memorized item; none typed sends none', async () => {
    const typed = render(<AddMemorizedSheet visible onClose={jest.fn()} day="2026-11-03" />);
    await flush();
    await openPicker(typed);
    await wholePages(typed, 1);
    fireEvent.changeText(typed.getByTestId('add-memorized-minutes'), '25');
    fireEvent.press(typed.getByTestId('add-memorized-add'));
    await flush();
    expect(queueChange).toHaveBeenCalledWith({ kind: 'memorization.mark', day: '2026-11-03', pages: [4], verses: ayahsOnPage(4), at: expect.any(Number), minutes: 25 });
    typed.unmount();

    (queueChange as unknown as jest.Mock).mockClear();
    const none = render(<AddMemorizedSheet visible onClose={jest.fn()} day="2026-11-03" />);
    await flush();
    await openPicker(none);
    await wholePages(none, 1);
    fireEvent.press(none.getByTestId('add-memorized-add'));
    await flush();
    expect((queueChange as unknown as jest.Mock).mock.calls).toEqual([[{ kind: 'memorization.mark', day: '2026-11-03', pages: [4], verses: ayahsOnPage(4), at: expect.any(Number) }]]);
  });

  it('[MEM-5] [MEM-8] from a sitting it is already chosen, from the first ayah to go to the end of the pages it held, with its minutes; the picker keeps to those pages', async () => {
    const screen = render(<AddMemorizedSheet visible onClose={jest.fn()} day="2026-11-03" sitting={{ pages: [562, 563], minutes: 41 }} />);
    await flush();
    expect(flatText(screen.getByTestId('add-memorized-name'))).toBe('Al-Mulk, first 2 pages');
    expect(screen.getByTestId('add-memorized-minutes').props.value).toBe('41');
    await openPicker(screen, 'add-memorized-change');
    // It opens where the choice ends, the sitting's last page, and goes no further either way than the sitting's pages.
    expect(screen.queryByTestId('memorized-picker-next')).toBeNull();
    fireEvent.press(screen.getByTestId('memorized-picker-prev'));
    await flush();
    expect(screen.queryByTestId('memorized-picker-prev')).toBeNull();
    fireEvent.press(screen.getByTestId('memorized-picker-cancel'));
    await flush();
    fireEvent.press(screen.getByTestId('add-memorized-add'));
    await flush();
    const ayahs = Array.from({ length: 26 }, (_, i) => AL_MULK(i + 1));
    expect(queueChange).toHaveBeenCalledWith({ kind: 'memorization.mark', day: '2026-11-03', pages: [562, 563], verses: ayahs, at: expect.any(Number), minutes: 41 });
  });

  it('[MEM-1] from a sitting, the ayah it stopped at tapped: one page whole and the top of the next', async () => {
    const onAdded = jest.fn();
    const screen = render(<AddMemorizedSheet visible onClose={jest.fn()} day="2026-11-03" sitting={{ pages: [562, 563], minutes: 41 }} onAdded={onAdded} />);
    await flush();
    // Already chosen to the sitting's end: its last page opens the picker there.
    await openPicker(screen, 'add-memorized-preview-563');
    tapAyah(screen, 563, AL_MULK(20));
    fireEvent.press(screen.getByTestId('memorized-picker-done'));
    await flush();
    expect(flatText(screen.getByTestId('add-memorized-name'))).toBe('Al-Mulk, first 2 pages');
    fireEvent.press(screen.getByTestId('add-memorized-add'));
    await flush();
    const alMulk = Array.from({ length: 20 }, (_, i) => AL_MULK(i + 1));
    expect(queueChange).toHaveBeenCalledWith({ kind: 'memorization.mark', day: '2026-11-03', pages: [562, 563], verses: alMulk, at: expect.any(Number), minutes: 41 });
    const [next, numbers] = mockUpdatePages.mock.calls[0] as unknown as [{ pageNumber: number; status: string; verses?: number[] | null }[], number[]];
    expect(numbers).toEqual([562, 563]);
    expect(next.find((p) => p.pageNumber === 562)).toMatchObject({ status: 'memorized', verses: null });
    expect(next.find((p) => p.pageNumber === 563)).toMatchObject({ status: 'in_progress', verses: alMulk.slice(12) });
    expect(onAdded).toHaveBeenCalledWith({ ayahs: alMulk, pages: [562, 563], previous: [mockPages[561], mockPages[562]] });
  });
});
