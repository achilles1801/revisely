// Right to left, a screen's words start at the right, as its rows do (BEHAVIOUR.md LANG-3). React Native turns 'left' to right
// there; a Text told nothing stayed at the left on an iPhone, so the prayer alert's sheet and Revo's Memory had their rows
// mirrored and their words at the wrong end (Nov 30 2026).
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

jest.mock('react-native/Libraries/ReactNative/I18nManager', () => {
  const actual = jest.requireActual('react-native/Libraries/ReactNative/I18nManager').default;
  return { __esModule: true, default: { ...actual, isRTL: true, getConstants: () => ({ ...actual.getConstants(), isRTL: true }) } };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../lib/firebase', () => ({ auth: { currentUser: null }, db: {} }));
jest.mock('../../../lib/athan', () => ({ athanEnabled: () => true }));
jest.mock('../../prayer/useChosenAthanVoice', () => ({ useChosenAthanVoice: () => null }));
const mockPalette = require('../../../theme/v2').paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

import { ActionSheet } from '../ActionSheet';
import { Text } from '../Text';
import { UndoToast } from '../../revision/UndoToast';
import { SectionFooter, SectionHeader, GroupedRow } from '../../plan/Grouped';
import { PrayerAlertSheet } from '../../prayer/PrayerAlertSheet';
import { RevoHistory, RevoMemory, RevoOptIn } from '../../revo/RevoPages';
import { RevoText, UserBubble } from '../../revo/RevoParts';
import { MeaningText } from '../../beginner/MeaningText';
import { __setRevoBackendForTests } from '../../../lib/revo/backend';
import { createMemoryRevoBackend } from '../../../lib/revo/memoryBackend';

const hidden = { includeHiddenElements: true };
/** What is read of a rendered node (react-test-renderer has no types here). */
interface Node {
  type: unknown;
  parent: Node | null;
  children: (Node | string)[];
  props: { style?: object };
}
/** Every line of text drawn (a Text inside another is a part of its line), with where it is told to start. */
function lines(): { text: string; align: unknown }[] {
  const words = (n: Node | string): string => (typeof n === 'string' ? n : n.children.map(words).join(''));
  const isText = (n: Node | null): boolean => n != null && (n.type as unknown) === 'Text';
  return (screen.UNSAFE_root as unknown as { findAll(keep: (n: Node) => boolean): Node[] })
    .findAll((n) => isText(n))
    .filter((n) => {
      for (let p = n.parent; p; p = p.parent) if (isText(p)) return false;
      return true;
    })
    .map((n) => ({ text: words(n), align: (StyleSheet.flatten(n.props.style) as { textAlign?: string } | undefined)?.textAlign }));
}
const start = (...texts: string[]) => {
  const all = lines();
  for (const text of texts) expect(all.filter((l) => l.text === text)).toEqual(all.filter((l) => l.text === text).map((l) => ({ ...l, align: 'left' })));
  for (const text of texts) expect(all.map((l) => l.text)).toContain(text);
};

it('[LANG-3] a Text starts where the line does; its own style still decides; a word in a sentence is the sentence’s', () => {
  render(
    <View>
      <Text testID="plain" style={{ fontSize: 15 }} numberOfLines={2}>
        plain
      </Text>
      <Text testID="none">none</Text>
      <Text testID="centred" style={[{ fontSize: 15 }, { textAlign: 'center' }]}>
        a <Text testID="word" style={{ color: 'red' }}>word</Text>
      </Text>
      <Text testID="end" style={{ textAlign: 'right' }}>
        end
      </Text>
    </View>,
  );
  const of = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;
  expect(of('plain')).toEqual({ textAlign: 'left', fontSize: 15 });
  expect(screen.getByTestId('plain').props.numberOfLines).toBe(2);
  expect(of('none')).toEqual({ textAlign: 'left' });
  expect(of('centred').textAlign).toBe('center');
  expect(of('word')).toEqual({ color: 'red' });
  expect(of('end').textAlign).toBe('right');
});

it('[LANG-3] the prayer alert’s sheet: its headings, the sounds and their lines, the voice', () => {
  render(<PrayerAlertSheet prayer="dhuhr" onClose={() => undefined} onVoice={() => undefined} />);
  start('Reminder before', 'Sound', 'Standard tone', 'Athan', 'At the prayer’s time. A reminder before it has the standard tone', 'Silent', 'A banner only');
});

it('[LANG-3] Revo’s Memory, History and first page', async () => {
  __setRevoBackendForTests(createMemoryRevoBackend({}));
  const settings = { revoOn: true, memoryOn: true, mushafOn: true } as never;
  render(<RevoMemory uid="u" settings={settings} today="2026-11-30" onBack={() => undefined} />);
  await act(async () => undefined);
  const memory = lines().filter((l) => l.align !== 'center');
  expect(memory.filter((l) => l.align !== 'left' && !['Memory'].includes(l.text))).toEqual([]);
  expect(memory.filter((l) => l.align === 'left').length).toBeGreaterThanOrEqual(3);
  screen.unmount();
  render(<RevoHistory uid="u" onBack={() => undefined} onOpen={() => undefined} onNew={() => undefined} />);
  await act(async () => undefined);
  expect(lines().filter((l) => l.align === 'left').length).toBeGreaterThanOrEqual(1);
  screen.unmount();
  render(<RevoOptIn onTurnOn={() => undefined} onNotNow={() => undefined} busy={false} error={null} />);
  // What is sent, to whom: at the start. The title, the sentence under it and the small print: centred, as they were.
  expect(lines().filter((l) => l.align === 'left').length).toBeGreaterThanOrEqual(8);
  expect(lines().filter((l) => l.align === 'center').length).toBeGreaterThanOrEqual(2);
});

it('[LANG-3] a grouped list’s title, rows and footer (Athan voice, Calculation, the schedule’s editor, Audio Options)', () => {
  render(
    <View>
      <SectionHeader title="Voices" />
      <GroupedRow title="Name" subtitle="Its line" value="Value" />
      <SectionFooter>A notification plays the first 30 seconds.</SectionFooter>
    </View>,
  );
  start('Voices', 'Name', 'Its line', 'A notification plays the first 30 seconds.');
  expect(screen.queryAllByText(/./, hidden).length).toBeGreaterThan(3);
});

it('[LANG-3] a menu’s rows and their lines, and the bar that says what was done', async () => {
  render(
    <ActionSheet
      visible
      onClose={() => undefined}
      title="Memorizing"
      actions={[
        { key: 'goal', label: 'Goal', subtitle: 'Half a page a day', icon: 'flag-outline', section: 'Section', onPress: () => undefined },
        { key: 'break', label: 'Take a break', detail: 'Detail', onPress: () => undefined },
      ]}
    />,
  );
  await act(async () => undefined);
  start('Section', 'Goal', 'Half a page a day', 'Take a break', 'Detail');
  screen.unmount();
  render(<UndoToast visible message="Your goal: half a page a day" onUndo={() => undefined} onDismiss={() => undefined} />);
  start('Your goal: half a page a day', 'Undo');
  screen.unmount();
  render(<UndoToast visible message="Copied" onDismiss={() => undefined} />);
  start('Copied');
});

it('[LANG-3] words that aren’t the app’s own start where their own language does: Revo’s answer, what was asked, a meaning', () => {
  const align = (text: string) => lines().find((l) => l.text === text)?.align;
  render(
    <View>
      <RevoText text="Start with Juz 29. It’s been 12 days." />
      <RevoText text="ابدأ بالجزء ٢٩، مضى عليه ١٢ يومًا." />
      <UserBubble text="What should I revise first?" />
      <MeaningText meaning={{ version: '1', segments: [{ text: 'All praise is for Allah' }], footnotes: [{ mark: '1', text: 'The Lord of all worlds.' }] }} style={{}} />
    </View>,
  );
  // 'right' is the screen's left right to left (React Native turns it round): English at the left, Arabic at the right.
  expect(align('Start with Juz 29. It’s been 12 days.')).toBe('right');
  expect(align('ابدأ بالجزء ٢٩، مضى عليه ١٢ يومًا.')).toBe('left');
  expect(align('What should I revise first?')).toBe('right');
  expect(align('All praise is for Allah')).toBe('right');
  expect(align('1 The Lord of all worlds.')).toBe('right');
});
