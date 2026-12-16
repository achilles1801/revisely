// A menu's rows are chrome (TEXT-1, SHEET-3): their words stop growing at 1.4 times, as the sheet's title and Cancel do, so a four-row
// menu is whole on an SE at the largest text, without a scroll. Before Dec 9 2026 the rows grew with the phone's text: at the largest
// size an SE showed two rows of four (found by the After the take session). Laid out with jest/staticFit (an estimate that errs wide).
import React from 'react';
import { render } from '@testing-library/react-native';
import { ActionSheet, type SheetAction } from '../ActionSheet';
import { ContextMenu } from '../ContextMenu';
import { sheetMaxHeight } from '../Sheet';
import { allOf, find, flatStyle, heightOf, type HostNode } from '../../../../jest/staticFit';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, size }: { name: string; size?: number }) => <Text testID={`icon-${name}`} style={{ width: size ?? 22 }}>{name}</Text> };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = jest.requireActual('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteLight, theme: v2ThemeColors(false), isDark: false }) };
});

/** The phones: an SE (its top inset 20) and a Pro Max (62); the largest accessibility text size. */
const PHONES = { SE: { width: 375, height: 667, top: 20 }, 'Pro Max': { width: 440, height: 956, top: 62 } } as const;
const LARGEST = 3.12;

const noop = () => undefined;
// A take's menu in the day (four rows, the longest words a menu has there), and a choice list with second lines.
const MENUS: Record<string, SheetAction[]> = {
  take: [
    { key: 'marks', label: 'Show its marks', icon: 'eye-outline', onPress: noop },
    { key: 'play', label: 'Listen to the recording', icon: 'play-outline', onPress: noop },
    { key: 'again', label: 'Recite it again', icon: 'mic-outline', onPress: noop },
    { key: 'delete', label: 'Delete this take', icon: 'trash-outline', destructive: true, onPress: noop },
  ],
  choice: [
    { key: 'a', label: 'Mark mistakes', subtitle: 'Words, harakat and letters', icon: 'checkmark-done-outline', selected: true, onPress: noop },
    { key: 'b', label: 'Test me', subtitle: 'The page hides as you go', icon: 'eye-off-outline', onPress: noop },
    { key: 'c', label: 'Just record', subtitle: 'Nothing is checked', icon: 'radio-button-on-outline', onPress: noop },
    { key: 'd', label: 'Read along', detail: 'Off', icon: 'book-outline', onPress: noop },
  ],
};

function sheet(actions: SheetAction[]): HostNode {
  const screen = render(<ActionSheet visible onClose={noop} title="Taha, first 5 pages" actions={actions} testID="menu" />);
  return find(screen.toJSON() as HostNode, 'menu') as HostNode;
}

describe('[SHEET-3] [TEXT-1] a menu’s rows are chrome', () => {
  it.each(Object.keys(MENUS))('every word of the %s menu’s rows stops growing at 1.4 times', (menu) => {
    const panel = sheet(MENUS[menu]);
    const rows = MENUS[menu].map((a) => find(panel, `sheet-action-${a.key}`) as HostNode);
    const texts = rows.flatMap((r) => allOf(r, 'Text')).filter((t) => !String(t.props.testID ?? '').startsWith('icon-'));
    expect(texts.length).toBeGreaterThanOrEqual(4);
    for (const text of texts) expect(text.props.maxFontSizeMultiplier).toBe(1.4);
  });

  it.each(Object.entries(PHONES).flatMap(([phone, p]) => Object.keys(MENUS).map((menu) => [phone, menu, p] as const)))(
    'on the %s, at the largest text, the %s menu is whole without a scroll',
    (_phone, menu, p) => {
      const panel = sheet(MENUS[menu]);
      // Laid out whole (the test's window isn't the phone's, so its own maxHeight is left out), against the phone's sheet room.
      const style = flatStyle(panel.props.style);
      expect(heightOf({ ...panel, props: { ...panel.props, style: { ...style, maxHeight: undefined } } }, p.width, LARGEST)).toBeLessThanOrEqual(
        sheetMaxHeight(p.height, 0, p.top),
      );
    },
  );

  it('the held menu’s rows and its label stop at 1.4 times too; what is held (a note’s words) still grows', () => {
    const screen = render(
      <ContextMenu
        visible
        onClose={noop}
        preview={{ label: 'Note at 9:14 PM', text: 'Al-Isra 17:23 kept slipping into 17:24' }}
        actions={[
          { key: 'edit', label: 'Edit note', icon: 'create-outline', onPress: noop },
          { key: 'delete', label: 'Delete note', icon: 'trash-outline', destructive: true, onPress: noop },
        ]}
        testID="held"
      />,
    );
    const menu = find(screen.toJSON() as HostNode, 'held') as HostNode;
    const texts = allOf(menu, 'Text').filter((t) => !String(t.props.testID ?? '').startsWith('icon-'));
    const capOf = (words: string) => texts.find((t) => JSON.stringify(t.children).includes(words))?.props.maxFontSizeMultiplier;
    expect([capOf('Edit note'), capOf('Delete note'), capOf('Note at 9:14 PM')]).toEqual([1.4, 1.4, 1.4]);
    expect(capOf('kept slipping')).toBeUndefined();
  });
});
