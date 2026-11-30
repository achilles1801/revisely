// The goal's ways in (MEM-17): Activity's row as "Set a memorizing goal", the page's row, the menu's words and the offer, in
// English and Arabic at the usual and the largest text. Widths by jest/staticFit: an estimate, never a device's layout.
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <Text testID={`icon-${name}`}>{name}</Text> };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

import { DesignProvider } from '../../../design/DesignContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import { i18n, t } from '../../../i18n';
import { allOf, flatStyle, heightOf, lineWidth, tooWide, type HostNode } from '../../../../jest/staticFit';
import { NAME_MIN_SCALE, nameRoom, rowInside } from '../../../lib/activityRowValues';
import { SectionRow } from '../../activity/SectionRow';
import { SetGoalRow } from '../SetGoalRow';

const WIDTHS = [320, 375, 402, 440];
const SCALES = { usual: 1, largest: 3.12 } as const;

async function draw(ui: React.ReactElement): Promise<HostNode> {
  render(
    <DesignProvider initial={{}}>
      <ThemeProvider>{ui}</ThemeProvider>
    </DesignProvider>,
  );
  await act(async () => {});
  return screen.toJSON() as unknown as HostNode;
}

afterEach(() => i18n.changeLanguage('en'));

describe.each(['en', 'ar'] as const)('[MEM-17] in %s', (lang) => {
  it.each(WIDTHS)('Activity’s row says it whole on one line at %s pt, at every text size', async (width) => {
    await i18n.changeLanguage(lang);
    const root = await draw(<SectionRow title={t('activity.memorizing.goal.set')} onPress={() => undefined} testID="row" />);
    const name = allOf(root, 'Text').find((n) => n.props.testID === 'row-name')!;
    const st = flatStyle(name.props.style);
    for (const scale of [1, 1.2, 1.4]) {
      // It may shrink to NAME_MIN_SCALE before it would be cut, as every row's name may (ACT-37).
      expect(lineWidth(t('activity.memorizing.goal.set'), st.fontSize * scale * NAME_MIN_SCALE, st.fontWeight)).toBeLessThanOrEqual(nameRoom(rowInside(width), 0));
    }
  });

  it.each(WIDTHS.flatMap((w) => (Object.keys(SCALES) as (keyof typeof SCALES)[]).map((s) => [w, s] as const)))('the page’s row at %s pt, %s text: 44 pt at least, nothing too wide', async (width, size) => {
    await i18n.changeLanguage(lang);
    const root = await draw(<SetGoalRow onPress={() => undefined} />);
    expect(tooWide(root, width - 32, SCALES[size])).toEqual([]);
    expect(heightOf(root, width - 32, SCALES[size])).toBeGreaterThanOrEqual(44);
    expect(allOf(root, 'Text').every((n) => n.props.numberOfLines == null)).toBe(true);
  });
});
