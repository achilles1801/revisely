// A name and its value are both read at every text size (BEHAVIOUR.md TEXT-1; Majd's pick of the redesign audit's board 16, Nov
// 29 2026): the rows of Audio Options, Edit schedule and Calculation (one row, plan/Grouped), a day's blocks, All activity and
// Last revised, as rendered at the usual text and at an iPhone SE's largest. What a phone draws: the board's pictures.
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';
import { textWidth } from '../../../jest/textWidth';
import { ActivityItemRow } from '../../../src/components/activity/ActivityItemRow';
import { DayBlock, ItemLine } from '../../../src/components/activity/DayBlockFrame';
import { StrengthCounts } from '../../../src/components/activity/DayParts';
import { GroupedRow, SectionFooter } from '../../../src/components/plan/Grouped';
import { InlineStepper } from '../../../src/components/plan/InlineStepper';
import { PillTabs } from '../../../src/components/v2/PillTabs';
import { ThreadRow } from '../../../src/components/v2/ThreadRow';
import { Text } from 'react-native';
import { t } from '../../../src/i18n';

const mockPalette = new Proxy({}, { get: () => '#000000' });
jest.mock('../../../src/context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('../../../src/design/haptics', () => ({ useHaptics: () => ({ selection: jest.fn() }) }));

/** iOS's text sizes, the usual and up (AX5 is 3.12). */
const SIZES = [1, 1.12, 1.24, 1.35, 1.65, 2, 2.4, 2.8, 3.12];
const LARGE = SIZES.filter((s) => s > 1.35);
const USUAL = SIZES.filter((s) => s <= 1.35);

let dims: jest.SpyInstance | null = null;
const at = (fontScale: number, width = 375) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 667, scale: 2, fontScale });
};
afterEach(() => {
  dims?.mockRestore();
  dims = null;
});

const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as object) as Record<string, unknown>;
const limit = (el: { props: { maxFontSizeMultiplier?: number } }) => el.props.maxFontSizeMultiplier;
/** A text that is never cut: it has no line limit. */
const uncut = (el: { props: { numberOfLines?: number } }) => el.props.numberOfLines === undefined;

describe('[TEXT-1] a settings-like row (Audio Options, Edit schedule, Calculation)', () => {
  const row = () => render(<GroupedRow title="Reciter" value="Al-Husary (Murattal)" accessory="chevron" onPress={jest.fn()} testID="row" />);

  it.each(LARGE)('[TEXT-1] at %f×: the value is a grey line under the whole name, neither cut', (size) => {
    at(size);
    row();
    const name = screen.getByText('Reciter');
    const value = screen.getByTestId('row-value');
    expect([uncut(name), uncut(value)]).toEqual([true, true]);
    expect([limit(name), limit(value)]).toEqual([1.4, 1.4]);
    expect(flat(value).fontSize).toBe(13);
    // Under it: in the name's own column, not at the row's end.
    expect(flat(value).textAlign).toBeUndefined();
    expect(screen.queryByTestId('row-pair')).toBeNull();
  });

  it.each(USUAL)('[TEXT-1] at %f×: at the line’s two ends, under the name where both don’t fit, the value never cut', (size) => {
    at(size);
    row();
    const value = screen.getByTestId('row-value');
    expect(uncut(value)).toBe(true);
    expect(limit(value)).toBe(1.4);
    expect(flat(value).fontSize).toBe(15);
    const pair = value.parent!.parent!;
    expect(flat(pair)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' });
  });

  it('[TEXT-1] a control stays beside its name, which wraps; no word of a name is wider than the room left', () => {
    at(3.12);
    render(<GroupedRow title={t('verse.audio.speed')} trailing={<InlineStepper value={0} min={0} max={3} onChange={jest.fn()} label="speed" formatValue={() => '1×'} />} testID="row" />);
    expect(uncut(screen.getByText(t('verse.audio.speed')))).toBe(true);
    expect(limit(screen.getByText('1×'))).toBe(1.4);
    // 15 pt text at 1.4× (the regular 13 pt's widths, which are spaced wider): an icon (24) and its gap, the stepper (93, its figure and 12 between)
    // or the chevron, on an SE and a zoomed one.
    const wide = (word: string) => textWidth(word, 'meta@13', (15 / 13) * 1.4);
    const beside = (value: string) => 93 + 12 + Math.max(24, wide(value)) + 16;
    for (const width of [320, 375]) {
      for (const [name, value] of [
        [t('verse.audio.speed'), '1.75×'],
        [t('plan.builder.pagesPerDay'), '60'],
        [t('plan.edit.ajzaPerDay'), '30'],
        ['Maghrib', '−30 min'],
      ])
        for (const word of name.split(' ')) expect(wide(word)).toBeLessThanOrEqual(width - 32 - beside(value));
      for (const name of [t('plan.edit.dailyAmount'), t('prayer.calculation.highLatitudes'), t('prayer.calculation.method'), t('plan.edit.savedPlans')])
        for (const word of name.split(' ')) expect(wide(word)).toBeLessThanOrEqual(width - 32 - 40 - 32);
    }
  });
});

describe('[TEXT-1] what else those screens draw', () => {
  const options = ['Page', 'Surah', 'Juz’', 'Custom'].map((label) => ({ value: label, label }));

  it.each(SIZES)('[TEXT-1] at %f×: Audio Options’ pills share the row, or at large text each is as wide as its word (“Cus…”)', (size) => {
    at(size);
    render(<PillTabs options={options} value="Page" onChange={jest.fn()} wraps testID="pills" />);
    const pill = flat(screen.getByTestId('pill-Custom'));
    if (size > 1.35) {
      expect(flat(screen.getByTestId('pills')).flexWrap).toBe('wrap');
      expect(pill).toMatchObject({ flexGrow: 1, flexBasis: 'auto' });
      expect(pill.flex).toBeUndefined();
    } else {
      expect(flat(screen.getByTestId('pills')).flexWrap).toBeUndefined();
      expect(pill.flex).toBe(1);
    }
  });

  it('[TEXT-1] elsewhere the pills share the row at any size, as they did', () => {
    at(3.12);
    render(<PillTabs options={options} value="Page" onChange={jest.fn()} testID="pills" />);
    expect(flat(screen.getByTestId('pill-Custom')).flex).toBe(1);
  });

  it('[TEXT-1] a section’s footer stops growing too (it filled the screen)', () => {
    at(3.12);
    render(<SectionFooter>Also used for “Start day at fajr”.</SectionFooter>);
    expect(limit(screen.getByText('Also used for “Start day at fajr”.'))).toBe(1.4);
  });

  it('[TEXT-1] a day’s three counts fit one line on an SE at the largest text', () => {
    at(3.12);
    render(<StrengthCounts counts={{ weak: 2, moderate: 4, strong: 12 }} />);
    for (const word of ['2', '4', '12', 'weak', 'moderate', 'strong']) expect(limit(screen.getByText(word))).toBe(1.4);
    const { columnGap } = flat(screen.getByTestId('activity-strength'));
    const count = (n: string, label: string) => 7 + 2 + 4 + textWidth(n, 'meta@13', 1.4) * 1.05 + 4 + textWidth(label, 'meta@13', 1.4);
    expect(count('2', 'weak') + count('4', 'moderate') + count('12', 'strong') + 2 * (columnGap as number)).toBeLessThanOrEqual(375 - 64 - 16);
  });
});

describe('[TEXT-1] a day’s block', () => {
  const block = () =>
    render(
      <DayBlock
        mark={null}
        title="Revised"
        figure="18 of 20"
        subline="Juz 28 · Al-Mujadila to At-Tahrim · 34 min"
        items={[
          <ItemLine key="a" icon="create-outline" right="6:10 AM · 12 min">
            <Text>Ya-Sin, p. 440–445</Text>
          </ItemLine>,
        ]}
        testID="block"
      />,
    );

  it.each(SIZES)('[TEXT-1] at %f×: the title whole, its figure under it where both don’t fit', (size) => {
    at(size);
    block();
    const title = screen.getByText('Revised');
    const figure = screen.getByText('18 of 20');
    expect([uncut(title), uncut(figure)]).toEqual([true, true]);
    expect([limit(title), limit(figure)]).toEqual([1.4, 1.4]);
    expect(flat(screen.getByTestId('block-title'))).toMatchObject({ flexWrap: 'wrap', justifyContent: 'space-between' });
    // Side by side on an SE at any size: 16 and 15 pt at their limit, in what the mark and the gutters leave.
    expect(textWidth('Revised', 'title@17', (16 / 17) * 1.4) + 8 + textWidth('18 of 20', 'title@17', (15 / 17) * 1.4)).toBeLessThanOrEqual(375 - 32 - 48);
  });

  it('[TEXT-1] at large text the sub-line wraps and an entry’s time goes under its words', () => {
    at(3.12);
    block();
    expect(uncut(screen.getByTestId('block-subline'))).toBe(true);
    expect(limit(screen.getByTestId('block-subline'))).toBe(1.4);
    const words = screen.getByText('Ya-Sin, p. 440–445');
    expect(within(words.parent!.parent!).getByText('6:10 AM · 12 min')).toBeTruthy();
    screen.unmount();
    at(1);
    block();
    expect(screen.getByTestId('block-subline').props.numberOfLines).toBe(1);
  });
});

describe('[TEXT-1] All activity’s and Last revised’s rows', () => {
  const item = { key: 'revision-1', kind: 'revision' as const, day: '2026-11-03', at: 1, title: 'Revised 18 of 20 pages', detail: 'Al-Mujadila to At-Tahrim · 34 min', search: '' };

  it.each(SIZES)('[TEXT-1] at %f×: what happened, and when it was beside it or under it', (size) => {
    at(size);
    render(<ActivityItemRow item={item} today="2026-11-03" onPress={jest.fn()} />);
    const name = screen.getByText(item.title);
    const when = screen.getByTestId('row-meta');
    expect([limit(name), limit(when), limit(screen.getByText(item.detail))]).toEqual([1.4, 1.4, 1.4]);
    // Centred as the header was: Home's Recent sessions are these rows too, and a baseline moved their "Today" a pixel.
    expect(flat(screen.getByTestId('row-words'))).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 });
    expect(uncut(name)).toBe(size > 1.35);
    expect(screen.getByText(item.detail).props.numberOfLines).toBe(size > 1.35 ? 3 : 1);
  });

  it('[TEXT-1] Last revised: a surah’s dates wrap at large text', () => {
    at(3.12);
    render(<ThreadRow mark={null} name="Al-Mujadila" meta="2 Nov · yesterday · 6 of 20 pages" metaBelow wraps />);
    expect(uncut(screen.getByText('2 Nov · yesterday · 6 of 20 pages'))).toBe(true);
    expect(limit(screen.getByText('2 Nov · yesterday · 6 of 20 pages'))).toBe(1.4);
  });

  it('a row that isn’t one of these is as it was (Home’s posts, Pages by strength)', () => {
    at(3.12);
    render(<ThreadRow mark={null} name="Today" meta="20 pages" />);
    expect(screen.getByText('Today').props.numberOfLines).toBe(1);
    expect(limit(screen.getByText('Today'))).toBeUndefined();
    expect(screen.queryByTestId('row-words')).toBeNull();
  });
});
