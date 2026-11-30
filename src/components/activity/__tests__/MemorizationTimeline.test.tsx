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
