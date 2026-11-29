// A screen's title is whole when the bar has room for it (BEHAVIOUR.md SET-7; Majd, Nov 29 2026: board 12 of the redesign
// audit, "build"). Found by the audit's captures on an SE: "Downloads and stor…" at the usual text (run 46258248538),
// "Mushaf and R…", "Help and supp…" at the largest (run 46264912945), beside an empty side of 84 points.
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { TopBar } from '../../../src/components/v2/TopBar';
import { lineWidth } from '../../../jest/staticFit';
import { t } from '../../../src/i18n';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});

const flat = (style: unknown): Record<string, any> => StyleSheet.flatten(style as never) ?? {};

/** The bar as drawn: its two sides and what is left for the title on a phone this wide. */
function bar(phone: number, props: React.ComponentProps<typeof TopBar>) {
  render(<TopBar {...props} />);
  const row = screen.toJSON() as any;
  const [left, , right] = row.children;
  const sides = [flat(left.props.style).width, flat(right.props.style).width];
  const room = phone - 2 * flat(row.props.style).paddingHorizontal - sides[0] - sides[1];
  screen.unmount();
  return { sides, room };
}

/** Every title over the back arrow alone. */
const TITLES = [
  ...(['account', 'accountDetails', 'revision', 'reminders', 'prayer', 'mushafRecite', 'revo', 'storage', 'appearance', 'help', 'about', 'testing'] as const).map((p) =>
    t(`settings.sections.${p}`),
  ),
  t('settings.title'),
  t('prayer.calculation.title'),
  t('prayer.notifications.title'),
  t('prayer.athan.title'),
  t('memorization.editor.title'),
  t('activity.all.title'),
  t('insights.lastRevised.title'),
  t('activity.strength.title'),
  t('activity.oneTab.calendar'),
  t('ramadan.page.title'),
  t('beginner.yours.title'),
];

it.each([
  ['the usual text', 1],
  ['the largest text (titles stop at 1.4 times)', 1.4],
])('[SET-7] on an SE at %s, every title over the back arrow alone is whole', (_name, scale) => {
  const { room } = bar(375, { title: 'Settings', onBack: () => undefined, separator: true });
  expect(TITLES).toContain('Downloads and storage');
  // barTitle: 17 points, semibold.
  expect(TITLES.filter((title) => lineWidth(title, 17 * scale, '600') > room)).toEqual([]);
});

it('[SET-7] the title stays centred: both sides are the same, with an action in the bar or without', () => {
  const back = () => undefined;
  const alone = bar(375, { title: 'Settings', onBack: back }).sides;
  expect(alone[0]).toBe(alone[1]);
  expect(alone[0]).toBeGreaterThanOrEqual(28);
  // Something on the right keeps the room two icons need, and a screen's own width is its own.
  expect(bar(375, { title: 'Edit schedule', onBack: back, right: <Text>Save</Text> }).sides).toEqual([84, 84]);
  expect(bar(375, { left: <Text>Cancel</Text>, title: 'A day' }).sides).toEqual([84, 84]);
  expect(bar(375, { title: 'Activity', onBack: back, sideWidth: 112 }).sides).toEqual([112, 112]);
});
