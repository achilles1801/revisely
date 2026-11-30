// [RMEM-3] [RECITE-37] A word still marked from earlier takes opens the card a take's mark opens, about its latest mistake, with
// its history in one box (Majd, Nov 30 2026: "why is that? is this something different or expected?").
import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { WordHistoryCard } from '../WordHistoryCard';
import { MarkCard } from '../../reciteLive/MarkCard';
import { setMarkCardLineForTests } from '../../../lib/release/markCardLine';
import { forgetWordWidthsForTests } from '../../reciteLive/wordWidths';
import { setQuranWordsForTests } from '../../../lib/recite/quranWords';
import { clippedArabic, arabicLines } from '../../../../jest/arabicLines';
import { touchHandlingAncestor } from '../../../../jest/scrollable';
import { START_TEXT } from '../../../i18n/direction';
import { wordMemories, type WordMemory } from '../../../lib/reciteMemory/memory';
import type { ClearRecord, TakeRecord } from '../../../lib/reciteMemory/record';
import type { Mark } from '../../../lib/reciteLive/contract';

let mockDark = false;
jest.mock('../../../context/ThemeContext', () => ({
  useTheme: () => {
    const palette = require('../../../theme/v2').paletteV2(mockDark, 'indigo');
    return { palette, theme: palette, isDark: mockDark };
  },
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-linear-gradient', () => {
  const { View } = jest.requireActual('react-native');
  return { LinearGradient: (p: object) => <View {...p} /> };
});
jest.mock('../../../lib/pageCache', () => ({ getCachedPageUri: () => 'file:///page.png', cachePage: async () => null }));

const { quranWords, wordsData } = require('../../../lib/recite/__fixtures__/quranWords');
const words = quranWords();
const text = (...points: number[]) => String.fromCodePoint(...points);
const KAHF = words.verseFirstWord(18, 24) as number;
let W = KAHF;
while (!words.uthmani(W).includes(text(0x646, 0x64e, 0x633, 0x650))) W++;
const DAY = 86_400_000;
const NOW = new Date(2026, 10, 30, 2, 4).getTime();
const dayOf = (n: number) => new Date(NOW - n * DAY).toISOString().slice(0, 10);
const haraka: Mark = { id: 'h', w: W, ayah: [18, 24], kind: 'harakat', sure: 'clear', slip: { expected: text(0x64e), heard: text(0x64f) }, heard: text(0x646, 0x64f, 0x633, 0x650, 0x64a, 0x62a, 0x64e), heardExact: false };
const wrong: Mark = { id: 'w', w: W, ayah: [18, 24], kind: 'word', detail: 'lookalike', sure: 'likely', heard: text(0x623, 0x64e, 0x645, 0x652, 0x631, 0x64e, 0x647, 0x64f, 0x645, 0x652), heardExact: true };
const take = (daysAgo: number, marks: Mark[], over: Partial<TakeRecord> = {}): TakeRecord =>
  ({
    id: `t${daysAgo}-${marks.length}`, kind: 'take', take: `t${daysAgo}`, createdAt: NOW - daysAgo * DAY, rev: 1, day: dayOf(daysAgo), level: 'strict', hidden: false,
    from: W - 20, to: W + 20, secs: 60, mistakes: marks.length, tajweed: 0, unclear: 0, accuracy: 0.97, marks, passed: [{ w: W, t: 3 }], recordingId: `rec${daysAgo}`, ...over,
  }) as unknown as TakeRecord;
const clearNow = (daysAgo: number, group: ClearRecord['group']): ClearRecord => ({ id: 'c', kind: 'clear', createdAt: NOW - daysAgo * DAY, rev: 1, day: dayOf(daysAgo), w: W, group }) as ClearRecord;
const memoryOf = (records: (TakeRecord | ClearRecord)[]): WordMemory => [...wordMemories(records).values()].find((m) => m.w === W) as WordMemory;

const PHONE = { max: { width: 440, height: 956, top: 62, bottom: 34 }, se: { width: 375, height: 667, top: 20, bottom: 0 } };
const calls = { clear: jest.fn(), play: jest.fn(), hear: jest.fn(), similar: jest.fn(), all: jest.fn(), close: jest.fn(), dismiss: jest.fn() };
let dims: jest.SpyInstance | null = null;
function at(phone: keyof typeof PHONE, fontScale: number, node: React.ReactElement) {
  const p = PHONE[phone];
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: p.width, height: p.height, scale: 3, fontScale });
  render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: p.width, height: p.height }, insets: { top: p.top, left: 0, right: 0, bottom: p.bottom } }}>{node}</SafeAreaProvider>);
  return p;
}
function show(memory: WordMemory, { phone = 'max' as keyof typeof PHONE, fontScale = 1, y = 300, playable = true, similar = false, all = true, today = dayOf(0), height = 330, voice = undefined as string | undefined } = {}) {
  const p = at(
    phone,
    fontScale,
    <WordHistoryCard
      memory={memory}
      words={words}
      anchor={{ x: 120, y, width: 70, height: 40 }}
      now={NOW}
      today={today}
      canPlay={() => playable}
      onPlay={calls.play}
      onClear={calls.clear}
      onHear={calls.hear}
      hearVoice={voice}
      onSimilar={calls.similar}
      hasSimilar={similar}
      onSeeAll={all ? calls.all : undefined}
      onClose={calls.close}
    />,
  );
  fireEvent(screen.getByTestId('past-card-layer'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: p.width, height: p.height } } });
  if (height) tall(height);
}
const tall = (height: number) => fireEvent(screen.getByTestId('mark-card-inside'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 380, height } } });
const says = (id: string) => [screen.getByTestId(id).props.children].flat().join('').replace(/\u2011/g, '-').replace(/\u00a0/g, ' ');
const card = () => StyleSheet.flatten(screen.getByTestId('past-card').props.style);

beforeEach(() => {
  setMarkCardLineForTests(true);
  setQuranWordsForTests(wordsData());
  forgetWordWidthsForTests();
  mockDark = false;
  jest.useFakeTimers();
  Object.values(calls).forEach((f) => f.mockClear());
});
afterEach(() => {
  jest.useRealTimers();
  dims?.mockRestore();
  setMarkCardLineForTests(undefined);
  setQuranWordsForTests(null);
});

describe('[RMEM-3] a past mistake’s card', () => {
  const boxes = () => screen.queryAllByTestId('mark-side').concat(screen.queryAllByTestId('mark-side-empty')).map((b) => b.props.accessibilityLabel);

  it('is the card a take’s mark opens: the same line, the same boxes, for every kind', () => {
    const kinds: Partial<Mark>[] = [
      haraka,
      { ...haraka, heard: undefined },
      { ...haraka, detail: 'shadda', slip: { expected: text(0x64a, 0x651), heard: text(0x64a) } },
      { kind: 'letter', slip: { expected: text(0x633), heard: text(0x635) }, heard: undefined },
      { kind: 'letter', slip: undefined, heard: undefined },
      { ...haraka, sure: 'likely' },
      wrong,
      { ...wrong, detail: 'sound', heard: undefined },
      { kind: 'skipped' },
      { kind: 'added', id: `${W}:added:trail`, detail: 'trail', heard: text(0x643, 0x64e) },
      { kind: 'tajweed', rule: 'madd_munfasil', got: 2, expected: 4 },
      { kind: 'tajweed', rule: 'iqlab' },
    ];
    for (const k of kinds) {
      const mark = { ...haraka, slip: undefined, heard: undefined, heardExact: undefined, ...k, w: W } as Mark;
      show(memoryOf([take(55, [mark])]));
      act(() => jest.runOnlyPendingTimers());
      const past = [boxes(), screen.queryByTestId('mark-card-slip')?.props.children ?? null, StyleSheet.flatten(screen.getByTestId('mark-line').props.style).height];
      screen.unmount();
      at('max', 1, <MarkCard marks={[mark]} words={words} anchor={{ x: 120, y: 300, width: 70, height: 40 }} onDismiss={calls.dismiss} onHear={calls.hear} onSimilar={calls.similar} hasSimilar={false} onClose={calls.close} />);
      act(() => jest.runOnlyPendingTimers());
      expect([mark.kind, past]).toEqual([mark.kind, [boxes(), screen.queryByTestId('mark-card-slip')?.props.children ?? null, StyleSheet.flatten(screen.getByTestId('mark-line').props.style).height]]);
      screen.unmount();
    }
  });

  it('names its place and the day of the mistake shown, and never how sure the checker was', () => {
    show(memoryOf([take(55, [haraka]), take(2, [])]));
    expect(screen.getByText('Wrong haraka')).toBeTruthy();
    expect(says('mark-card-place')).toBe('Al-Kahf, 4th page · Tue 6 Oct');
    screen.unmount();
    show(memoryOf([take(55, [haraka]), take(1, [{ ...wrong, kind: 'word' }])].slice(1)));
    expect(says('mark-card-place')).toMatch(/^Al-Kahf, 4th page · Yesterday, /);
  });

  it('has Clear now where a take’s mark has Not a mistake, until it is cleared', () => {
    const open = memoryOf([take(55, [haraka])]);
    show(open);
    expect(screen.queryByTestId('mark-card-dismiss')).toBeNull();
    fireEvent.press(screen.getByTestId('past-card-clear'));
    expect(calls.clear).toHaveBeenCalledWith(open);
    screen.unmount();
    show(memoryOf([take(55, [haraka]), take(3, []), take(2, [])]));
    expect(screen.queryByTestId('past-card-clear')).toBeNull();
  });

  it('plays the reciter’s own voice in the mistake shown, when that take is on the phone; Hear it and Similar phrases', () => {
    show(memoryOf([take(55, [haraka]), take(2, [])]), { similar: true });
    fireEvent.press(screen.getByTestId('past-try-play'));
    expect(calls.play.mock.calls[0][0].take.recordingId).toBe('rec55');
    fireEvent.press(screen.getByTestId('past-card-hear'));
    fireEvent.press(screen.getByTestId('past-card-similar'));
    expect([calls.hear, calls.similar].map((f) => f.mock.calls.length)).toEqual([1, 1]);
    screen.unmount();
    show(memoryOf([take(55, [haraka])]), { playable: false });
    expect(screen.queryByTestId('past-try-play')).toBeNull();
    expect(screen.queryByTestId('past-card-similar')).toBeNull();
  });

  it('[RECITE-36] Hear it says whose voice it plays when it isn’t the account’s, as on a take’s mark', () => {
    const memory = memoryOf([take(55, [haraka])]);
    show(memory, { voice: 'Al-Husary' });
    const said = screen.getByTestId('past-card-hear').props.accessibilityLabel;
    expect(said).toContain('Al-Husary');
    screen.unmount();
    show(memory);
    expect(screen.getByTestId('past-card-hear').props.accessibilityLabel).toBe('Hear it');
    screen.unmount();
    at('max', 1, <MarkCard marks={[haraka]} words={words} anchor={{ x: 120, y: 300, width: 70, height: 40 }} onDismiss={calls.dismiss} onHear={calls.hear} hearVoice="Al-Husary" onSimilar={calls.similar} hasSimilar={false} onClose={calls.close} />);
    expect(screen.getByTestId('mark-card-hear').props.accessibilityLabel).toBe(said);
  });

  it('a touch outside closes it', () => {
    show(memoryOf([take(55, [haraka])]));
    const backdrop = screen.getByTestId('mark-card-backdrop');
    expect(backdrop.props.onStartShouldSetResponder()).toBe(true);
    act(() => backdrop.props.onResponderGrant());
    expect(calls.close).toHaveBeenCalled();
  });

  it('where the card with the page’s line isn’t shown, it is as before', () => {
    setMarkCardLineForTests(false);
    show(memoryOf([take(55, [haraka]), take(2, [])]), { height: 0 });
    expect(screen.getAllByTestId('past-try-wrong')).toHaveLength(1);
    expect(screen.queryByTestId('mark-line')).toBeNull();
  });
});

describe('[RMEM-3] its history, in one box', () => {
  const many = (n: number, right: number) => Array.from({ length: n }, (_, i) => take(n - i + 3, i < n - right ? [haraka] : []));
  const tajweed: Mark = { id: 't', w: W, ayah: [18, 24], kind: 'tajweed', sure: 'clear', rule: 'ghunnah' } as Mark;
  it.each([
    ['1 take', [take(55, [haraka])], 'Wrong in your 1 take', 'Right on 2 days clears it', 0],
    ['2 takes, the second right', [take(55, [haraka]), take(2, [])], 'Wrong in 1 of 2 takes', 'Right on 1 more day clears it', 1],
    ['right today', [take(55, [haraka]), take(0, [])], 'Wrong in 1 of 2 takes', 'Right today. 1 more day clears it', 1],
    ['right twice the same day', [take(55, [haraka]), take(2, []), take(2, [], { id: 'x' })], 'Wrong in 1 of 3 takes', 'Right on 1 more day clears it', 1],
    ['wrong again after a right one', [take(55, [haraka]), take(4, []), take(2, [haraka])], 'Wrong in 2 of 3 takes', 'Right on 2 days clears it', 0],
    ['31 takes', many(31, 1), 'Wrong in 30 of 31 takes', 'Right on 1 more day clears it', 1],
    ['cleared by two right days', [take(55, [haraka]), take(3, []), take(2, [])], 'Wrong in 1 of 3 takes', 'Cleared: said right on 2 different days.', 2],
    ['cleared by hand', [take(55, [haraka]), clearNow(1, 'slip')], 'Wrong in your 1 take', 'Cleared by you.', 2],
    ['a tajweed note', [take(55, [tajweed]), take(2, [])], 'Wrong in 1 of 2 takes', 'Right on 1 more day with Strict on clears it', 1],
    ['a tajweed note, right today', [take(55, [tajweed]), take(0, [])], 'Wrong in 1 of 2 takes', 'Right today. 1 more day with Strict on clears it', 1],
  ])('%s', (_, records, often, clears, done) => {
    show(memoryOf(records as TakeRecord[]));
    expect([says('past-card-often'), says('past-card-clears')]).toEqual([often, clears]);
    const bars = (id: string) => screen.queryAllByTestId(id, { includeHiddenElements: true });
    expect(bars('past-card-day-done')).toHaveLength(done);
    expect(bars('past-card-day')).toHaveLength(2 - done);
    // No list of takes on it.
    expect(screen.queryByTestId('past-try-wrong') ?? screen.queryByTestId('past-try-right') ?? screen.queryByText('Your takes')).toBeNull();
  });

  it('opens every take, all of it one touch, and is read as one', () => {
    const m = memoryOf([take(55, [haraka]), take(2, [])]);
    show(m);
    const box = screen.getByTestId('past-card-see-all');
    expect(box.props.accessibilityLabel).toBe('Wrong in 1 of 2 takes. Right on 1 more day clears it. See all your takes here');
    expect(StyleSheet.flatten(box.props.style).minHeight).toBeGreaterThanOrEqual(44);
    fireEvent.press(box);
    expect(calls.all).toHaveBeenCalledWith(m);
    screen.unmount();
    show(m, { all: false });
    expect(screen.queryByTestId('past-card-see-all')).toBeNull();
    expect(screen.getByTestId('past-card-history').props.accessibilityLabel).toBe('Wrong in 1 of 2 takes. Right on 1 more day clears it');
  });

  it('is between the boxes and the buttons, its words never cut, starting where the language does', () => {
    show(memoryOf([take(55, [haraka]), take(2, [])]));
    for (const id of ['past-card-often', 'past-card-clears']) {
      const el = screen.getByTestId(id);
      expect([el.props.numberOfLines, StyleSheet.flatten(el.props.style).textAlign]).toEqual([undefined, START_TEXT.textAlign]);
      expect(StyleSheet.flatten(el.props.style).height).toBeUndefined();
    }
    const order = screen.UNSAFE_getAllByType(Text).map((n) => [n.props.children].flat().join(''));
    expect(order.indexOf('Wrong in 1 of 2 takes')).toBeGreaterThan(order.lastIndexOf('Should be'));
    expect(order.indexOf('Hear it')).toBeGreaterThan(order.indexOf('Right on 1 more day clears it'));
  });
});

describe('[RMEM-3] its place on the screen', () => {
  const memory = () => memoryOf([take(55, [haraka]), take(2, [])]);

  it('never on its word, light or dark, at any text size, on an SE and a Pro Max, wherever the word is', () => {
    for (const phone of ['max', 'se'] as const) {
      for (const fontScale of [1, 1.3, 3.5]) {
        for (const y of [90, 200, 330, 470, 560, PHONE[phone].height - 130]) {
          for (mockDark of [false, true]) {
            show(memory(), { phone, fontScale, y, height: phone === 'se' && fontScale > 1 ? 470 : 340 });
            tall(phone === 'se' && fontScale > 1 ? 420 : 300);
            expect(card().opacity).toBe(1);
            const scroll = StyleSheet.flatten(screen.getByTestId('mark-card-scroll').props.style).maxHeight as number;
            const top = card().top as number;
            const bottom = top + scroll + 28 + 2 * StyleSheet.hairlineWidth;
            expect([phone, fontScale, y, top >= y + 40 || bottom <= y + 0.5]).toEqual([phone, fontScale, y, true]);
            expect(top).toBeGreaterThanOrEqual(PHONE[phone].top);
            screen.unmount();
          }
        }
      }
    }
    mockDark = false;
  });

  it('keeps off the page’s slider where it fits without that room, and takes it where it doesn’t', () => {
    const foot = (p: (typeof PHONE)['max']) => p.height - p.bottom - 8 - 52;
    const bottom = () => (card().top as number) + (StyleSheet.flatten(screen.getByTestId('mark-card-scroll').props.style).maxHeight as number) + 28;
    show(memory(), { y: 300, height: 300 });
    expect(card().top).toBeGreaterThanOrEqual(340);
    expect(bottom()).toBeLessThanOrEqual(foot(PHONE.max) - 52);
    screen.unmount();
    // Here neither side holds it but for the slider's own room.
    show(memory(), { y: 400, height: 340 });
    expect(card().top).toBeGreaterThanOrEqual(440);
    expect(bottom()).toBeGreaterThan(foot(PHONE.max) - 52);
    expect(bottom()).toBeLessThanOrEqual(foot(PHONE.max));
  });

  it('past the smallest it scrolls inside, and the scroll is free to take a drag', () => {
    show(memory(), { phone: 'se', fontScale: 3.5, y: 300, height: 520 });
    tall(470);
    expect(screen.getByTestId('mark-card-scroll').props.scrollEnabled).toBe(true);
    expect(touchHandlingAncestor(screen.getByTestId('mark-card-scroll'))).toBeNull();
  });

  it('a change in what its history says measures it again', () => {
    show(memory());
    expect(card().opacity).toBe(1);
    screen.unmount();
    show(memoryOf([take(55, [haraka]), take(3, []), take(2, [])]), { height: 0 });
    expect(card().opacity).toBe(0);
    tall(320);
    expect(card().opacity).toBe(1);
  });

  it('no letter or sign is cut, the longest words included', () => {
    const longest: Mark = { ...wrong, heard: text(0x623, 0x646, 0x64f, 0x644, 0x652, 0x632, 0x650, 0x645, 0x64f, 0x643, 0x64f, 0x645, 0x64f, 0x648, 0x647, 0x64e, 0x627) };
    for (const phone of ['max', 'se'] as const) {
      for (const m of [haraka, longest]) {
        show(memoryOf([take(55, [m])]), { phone, fontScale: 1.3 });
        act(() => jest.runOnlyPendingTimers());
        const lines = arabicLines(screen.getByTestId('past-card'));
        expect(lines.length).toBeGreaterThan(0);
        expect(clippedArabic(screen.getByTestId('past-card'))).toEqual([]);
        screen.unmount();
      }
    }
  });
});
