// [MEM-14] Memorization's timeline on screen: nothing it says is cut to a line, its days are buttons, and Show goes a month down.
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = require('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(true, 'crimson'), theme: {}, isDark: true }) };
});
import { MemorizationTimeline } from '../MemorizationTimeline';
import { placeWords } from '../../../lib/memorizing/today';
import { plainText } from '../../../lib/passages';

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
  it('is outlined, not filled, opens its day, and is said; with nothing marked beside it the stretch is its pages, with no count of pages', () => {
    const s = draw({ sessions });
    const cell = (day: string) => Object.assign({}, ...[s.getByTestId(`memorizing-day-${day}`).props.style].flat(9).filter(Boolean));
    expect([cell('2026-11-06').borderWidth, cell('2026-11-06').backgroundColor]).toEqual([2, undefined]);
    expect([cell('2026-11-07').borderWidth, cell('2026-11-07').backgroundColor != null]).toEqual([undefined, true]);
    fireEvent.press(s.getByLabelText('6 November, worked on'));
    expect(s.onOpenDay).toHaveBeenCalledWith('2026-11-06');
    expect(s.getAllByText('1 day worked on')).toHaveLength(2);
    expect(s.getByText('An-Naml, 2nd page', { normalizer: plainText })).toBeTruthy();
    const bar = (day: string) => Object.assign({}, ...[s.getByTestId(`memorizing-bar-${day}`).props.style].flat(9).filter(Boolean));
    expect([bar('2026-11-20').borderWidth, bar('2026-11-20').backgroundColor]).toEqual([2, undefined]);
    expect(bar('2026-11-06').backgroundColor).toBeDefined();
    // The last day they memorized isn't the last they worked on it.
    expect(s.getByText('Last memorized 8 November')).toBeTruthy();
  });
  it('only ever worked on: today says nothing of a last day, and where is said when it is known', () => {
    const s = draw({ items: [], sessions: [{ id: 'a', day: '2026-11-28', pages: [] }, { id: 'b', day: '2026-11-25', pages: [377] }] });
    expect(s.getByTestId('memorizing-today')).toBeTruthy();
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
