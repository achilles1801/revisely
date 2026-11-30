// [MEM-14] Memorization's timeline on screen: nothing it says is cut to a line, its days are buttons, and Show goes a month down.
import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { EarlierMemorizing } from '../../../hooks/useEarlierMemorizing';
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'crimson'), theme: {}, isDark: true }) };
});
import { MemorizationTimeline } from '../MemorizationTimeline';
import { placeWords } from '../../../lib/memorizing/today';
import { plainText } from '../../../lib/passages';
import { i18n } from '../../../i18n';
import { allOf, find, flatStyle, lineWidth, type HostNode } from '../../../../jest/staticFit';

const items = [
  { day: '2026-10-28', pages: [374] },
  { day: '2026-11-07', pages: [377] },
  { day: '2026-11-08', pages: [378] },
];
const draw = (over: Partial<React.ComponentProps<typeof MemorizationTimeline>> = {}) => {
  const onOpenPage = jest.fn();
  const onOpenDay = jest.fn();
  return { onOpenPage, onOpenDay, ...render(<MemorizationTimeline items={items} today="2026-11-30" leftOff={27023} onOpenPage={onOpenPage} onOpenDay={onOpenDay} {...over} />) };
};

/** Every block laid out, one under the other, as the phone would. */
function layOut(s: ReturnType<typeof draw>) {
  const blocks = s.UNSAFE_root.findAll((n: any) => typeof n.type === 'string' && typeof n.props.onLayout === 'function');
  const box = blocks.find((n: any) => n.props.testID === 'memorizing-timeline')!;
  act(() => {
    let y = 0;
    for (const b of blocks) {
      if (b === box) continue;
      b.props.onLayout({ nativeEvent: { layout: { x: 0, y, width: 343, height: 60 } } });
      y += 60;
    }
    box.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 343, height: y } } });
  });
}
/** The line's parts from the top, its joins apart: "whole stretch-2026-11-06". */
const lineOf = (s: ReturnType<typeof draw>): string[] => {
  const ids: string[] = s.UNSAFE_root.findAll((n: any) => /^thread-/.test(n.props.testID ?? '')).map((n: any) => n.props.testID as string);
  return [...new Set(ids)].filter((id: string) => !/-to-/.test(id)).map((id: string) => id.replace(/^thread-([a-z]+)-/, '$1 '));
};
const earlier = (over: Partial<EarlierMemorizing> = {}): EarlierMemorizing => ({ items: [], sessions: [], next: undefined, loading: false, look: jest.fn(), load: jest.fn(), ...over });

describe('[MEM-14] one drawn line', () => {
  it('from the living end down to how it began, every part of it; not drawn until all of it is laid out', () => {
    const s = draw({ items: items.slice(1), goal: null });
    expect(lineOf(s)).toEqual([]);
    layOut(s);
    expect(lineOf(s)).toEqual(['ring end', 'loose break-2026-11-09', 'whole stretch-2026-11-07', 'dot foot']);
    expect(s.getByTestId('memorizing-start').props.children).toBe('First logged 7 November');
  });
  it('VoiceOver never meets it: it is a picture of what the words say', () => {
    const s = draw();
    layOut(s);
    expect(s.getByTestId('memorizing-thread', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
    expect(s.queryByTestId('memorizing-thread')).toBeNull();
  });
  it('with months still to show it goes on, loose, to the words that show them', () => {
    const s = draw();
    layOut(s);
    expect(lineOf(s).slice(-1)).toEqual(['loose foot']);
    expect(s.getByText('Show October')).toBeTruthy();
  });
  it('the living end: where they left off, its one button, and when they last memorized; the whole Qur’an memorized has no place and no button', () => {
    const s = draw();
    expect(s.getByTestId('memorizing-last').props.children).toBe('Last memorized 8 November');
    expect(s.getByTestId('memorizing-pick-up')).toBeTruthy();
    s.unmount();
    const whole = draw({ leftOff: null });
    expect(whole.getByText('Today')).toBeTruthy();
    expect(whole.queryByTestId('memorizing-pick-up')).toBeNull();
  });
});

describe('[MEM-14] older than the year', () => {
  it('asked once there is nothing more here, and only then', () => {
    const e = earlier();
    const s = draw({ earlier: e });
    expect(e.look).not.toHaveBeenCalled();
    fireEvent.press(s.getByText('Show October'));
    expect(e.look).toHaveBeenCalledTimes(1);
    // Not known yet (or offline): nothing is said, and it isn't called a beginning.
    expect([s.queryByTestId('memorizing-show-earlier'), s.queryByTestId('memorizing-start')]).toEqual([null, null]);
  });
  it('there is: the same tap shows its month; loading, it waits', () => {
    const e = earlier({ next: '2025-03-20' });
    const s = draw({ items: items.slice(1), earlier: e });
    fireEvent.press(s.getByText('Show March 2025'));
    expect(e.load).toHaveBeenCalledTimes(1);
    s.unmount();
    const busy = earlier({ next: '2025-03-20', loading: true });
    fireEvent.press(draw({ items: items.slice(1), earlier: busy }).getByTestId('memorizing-show-earlier'));
    expect(busy.load).not.toHaveBeenCalled();
  });
  it('there is none: it ends on the first thing logged', () => {
    const s = draw({ items: items.slice(1), earlier: earlier({ next: null }) });
    expect(s.getByTestId('memorizing-start').props.children).toBe('First logged 7 November');
    expect(s.queryByTestId('memorizing-show-earlier')).toBeNull();
  });
  it('of another year, it has its year', () => {
    const s = draw({ items: [{ day: '2025-03-20', pages: [10] }], earlier: earlier({ next: null }) });
    expect(s.getByTestId('memorizing-start').props.children).toBe('First logged 20 March 2025');
  });
  it('nothing this year and something before it: the end and the way there; nothing at all: nothing', () => {
    const s = draw({ items: [], earlier: earlier({ next: '2025-03-20' }) });
    expect(s.getByText('Show March 2025')).toBeTruthy();
    expect(s.getByTestId('memorizing-place')).toBeTruthy();
    s.unmount();
    expect(draw({ items: [], earlier: earlier({ next: null }) }).toJSON()).toBeNull();
  });
});

describe('[MEM-14] the timeline on screen', () => {
  it('says where they left off, when they last memorized, and each break in dates and words', () => {
    const s = draw();
    expect(s.getByText('Where you left off')).toBeTruthy();
    expect(plainText(placeWords(27023))).toBe('An-Naml, 3rd page');
    expect(s.getByText('Last memorized 8 November')).toBeTruthy();
    expect(s.getByText(/^No memorizing for .*3 weeks$/)).toBeTruthy();
    fireEvent.press(s.getByTestId('memorizing-pick-up'));
    expect(s.onOpenPage).toHaveBeenCalledWith(379);
  });

  it('a marked day opens its day; VoiceOver hears its date', () => {
    const s = draw();
    fireEvent.press(s.getByLabelText('8 November, memorized'));
    expect(s.onOpenDay).toHaveBeenCalledWith('2026-11-08');
  });

  it('starts with the last month, and Show October goes down to it', () => {
    const s = draw();
    expect(s.queryByTestId('memorizing-month-2026-10')).toBeNull();
    fireEvent.press(s.getByText('Show October'));
    expect(s.getByTestId('memorizing-month-2026-10')).toBeTruthy();
    expect(s.queryByTestId('memorizing-show-earlier')).toBeNull();
  });

  it('no line is cut: no text has a line limit but the button’s own', () => {
    const s = draw({ leftOff: 74020 });
    const limited = s.UNSAFE_root.findAll((n: { type: unknown; props: { numberOfLines?: number } }) => n.type === 'Text' && n.props.numberOfLines != null);
    expect(limited.map((n: { props: { children?: unknown } }) => n.props.children)).toEqual(['Pick up']);
  });

  it('nothing memorized by day: nothing; the whole Qur’an memorized: no place', () => {
    expect(draw({ items: [] }).toJSON()).toBeNull();
    expect(draw({ leftOff: null }).queryByTestId('memorizing-place')).toBeNull();
  });
});

describe('[MEM-14] [MEM-19] days worked on', () => {
  const sessions = [
    { id: 'a', day: '2026-11-06', pages: [377] },
    { id: 'b', day: '2026-11-20', pages: [378] },
  ];
  it('is a ring of dots, not filled, opens its day, and is said; with nothing marked beside it the stretch is its pages, with no count of pages', () => {
    const s = draw({ sessions });
    const cell = (day: string) => Object.assign({}, ...[s.getByTestId(`memorizing-day-${day}`).props.style].flat(9).filter(Boolean));
    // Dots, the one mark for it wherever it is drawn; marked is filled.
    expect([s.getByTestId('memorizing-dots-2026-11-06') != null, cell('2026-11-06').backgroundColor]).toEqual([true, undefined]);
    expect([s.queryByTestId('memorizing-dots-2026-11-07'), cell('2026-11-07').backgroundColor != null]).toEqual([null, true]);
    fireEvent.press(s.getByLabelText('6 November, worked on'));
    expect(s.onOpenDay).toHaveBeenCalledWith('2026-11-06');
    expect(s.getAllByText('1 day worked on')).toHaveLength(2);
    expect(s.getByText('An-Naml, 2nd page', { normalizer: plainText })).toBeTruthy();
    // The line: hollow where nothing was marked, whole where something was.
    layOut(s);
    expect(lineOf(s)).toEqual(['ring end', 'loose break-2026-11-21', 'hollow stretch-2026-11-20', 'loose break-2026-11-09', 'whole stretch-2026-11-06', 'loose break-2026-10-29', 'loose foot']);
    // The last day they memorized isn't the last they worked on it.
    expect(s.getByText('Last memorized 8 November')).toBeTruthy();
  });
  it('only ever worked on: today says nothing of a last day, and where is said when it is known', () => {
    const s = draw({ items: [], sessions: [{ id: 'a', day: '2026-11-28', pages: [] }, { id: 'b', day: '2026-11-25', pages: [377] }] });
    expect(s.queryByText(/^Last memorized/)).toBeNull();
    expect(s.getByText('Worked on')).toBeTruthy();
    expect(s.getByText('An-Naml, 1st page', { normalizer: plainText })).toBeTruthy();
    expect(s.queryByText(/^0 pages/)).toBeNull();
  });
  it('a month of days worked on is cut nowhere', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, day: `2026-11-${String(i + 1).padStart(2, '0')}`, pages: [377 + (i % 8)] }));
    const s = draw({ items: [], sessions: many, leftOff: 74020 });
    expect(s.getAllByLabelText(/, worked on$/)).toHaveLength(30);
    expect(s.getByText('30 days worked on')).toBeTruthy();
    const limited = s.UNSAFE_root.findAll((n: { type: unknown; props: { numberOfLines?: number } }) => n.type === 'Text' && n.props.numberOfLines != null);
    expect(limited.map((n: { props: { children?: unknown } }) => n.props.children)).toEqual(['Pick up']);
  });
});

describe('[MEM-18] the streak on Memorization’s page', () => {
  const kept = { goal: { kind: 'pages' as const, n: 1 }, rest: [], hidden: false, pausedOn: null, past: [] };
  const goal = (days: number, longest: number, waiting = false, onBreak = false) => ({ goal: { kept, streak: { days, longest, waiting }, onBreak } });
  const lines = (s: ReturnType<typeof draw>) => {
    const out: string[] = [];
    const walk = (n: any) => (typeof n === 'string' ? out.push(n) : n?.children?.forEach(walk));
    const el = s.queryByTestId('memorizing-streak');
    return el ? (walk({ children: s.UNSAFE_root.findByProps({ testID: 'memorizing-streak' }).findAll((n: any) => n.type === 'Text').flatMap((n: any) => n.props.children) }), out.filter((x) => /\w/.test(x))) : null;
  };
  it('days in a row and the longest; one day; waiting; ended; on a break; nothing ever marked, or no goal: none', () => {
    expect(lines(draw(goal(6, 10)))).toEqual(['6 days in a row', 'Longest: 10 days']);
    expect(lines(draw(goal(1, 1)))).toEqual(['1 day']);
    expect(lines(draw(goal(10, 10, true)))).toEqual(['10 days, waiting for today', 'Longest: 10 days']);
    expect(lines(draw(goal(0, 10)))).toEqual(['Starts again today', 'Longest: 10 days']);
    expect(lines(draw(goal(0, 1)))).toEqual(['Starts again today']);
    expect(lines(draw(goal(10, 12, false, true)))).toEqual(['On a break ·\u00a010 days kept', 'Longest: 12 days']);
    expect(lines(draw(goal(0, 12, false, true)))).toEqual(['On a break', 'Longest: 12 days']);
    expect(lines(draw(goal(0, 0)))).toBeNull();
    expect(lines(draw())).toBeNull();
  });
  it('days off are said, plain and not to open', () => {
    const off = { kept: { ...kept, rest: [6 as const] }, streak: { days: 2, longest: 2, waiting: false }, onBreak: false };
    // 7 November 2026 was a Saturday.
    const s = draw({ items: [{ day: '2026-11-06', pages: [377] }, { day: '2026-11-08', pages: [378] }], goal: off, today: '2026-11-08' });
    expect(s.getByText('1 rest day')).toBeTruthy();
    const cell = s.getByTestId('memorizing-day-2026-11-07');
    expect(cell.props.accessibilityLabel).toBe('7 November, a day off');
    fireEvent.press(cell);
    expect(s.onOpenDay).not.toHaveBeenCalled();
  });
});

const wordsOf = (n: HostNode | string): string => (typeof n === 'string' ? n : (n.children ?? []).map(wordsOf).join(''));
describe.each([['SE', 375], ['Pro Max', 440]] as const)('[MEM-14] [MEM-18] the timeline on an %s', (_phone, width) => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
    jest.restoreAllMocks();
  });
  it.each([['en', 1], ['en', 3.12], ['ar', 1], ['ar', 3.12]] as const)('in %s at ×%s: no word is wider than its line and nothing is cut, from one day to a year of everything', async (lang, scale) => {
    await i18n.changeLanguage(lang);
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 667, scale: 3, fontScale: scale });
    const day = (n: number) => new Date(Date.UTC(2026, 10, 30 - n)).toISOString().slice(0, 10);
    const kept = { goal: { kind: 'pages' as const, n: 1 }, rest: [5 as const], hidden: false, pausedOn: null, past: [] };
    const many = { kept, streak: { days: 400, longest: 400, waiting: true }, onBreak: false };
    const worked = Array.from({ length: 60 }, (_, i) => ({ id: `${i}`, day: day(3 * i), pages: [576] }));
    for (const props of [
      { items: [{ day: day(0), pages: [576] }], goal: { kept, streak: { days: 1, longest: 1, waiting: false }, onBreak: false } },
      { items: Array.from({ length: 200 }, (_, i) => ({ day: day(i + (i % 7 === 3 ? 1 : 0)), pages: [1 + (i % 604)] })), sessions: worked, goal: many },
      { items: [], sessions: worked, goal: { ...many, onBreak: true } },
    ]) {
      const s = draw({ ...props, today: day(0), leftOff: 74020 });
      const tree = s.toJSON() as unknown as HostNode;
      // Every row of it that could be too long wraps, so a word alone on its line is the widest there is.
      const over = allOf(tree, 'Text').flatMap((n) => {
        const st = flatStyle(n.props.style);
        const size = (st.fontSize ?? 14) * Math.min(scale, (n.props.maxFontSizeMultiplier as number) ?? 99);
        return wordsOf(n).split(/\s+/).filter((w) => lineWidth(w, size, st.fontWeight) > width - 32 - 34);
      });
      expect(over).toEqual([]);
      for (const id of ['memorizing-streak']) expect(flatStyle(find(tree, id)!.props.style).flexWrap).toBe('wrap');
      expect(allOf(tree, 'Text').filter((n) => n.props.numberOfLines != null && n.props.numberOfLines !== 1)).toEqual([]);
      s.unmount();
    }
  });
});
