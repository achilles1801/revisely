// An Activity row's grey line (BEHAVIOUR.md ACT-37): one line, always. The phone measures the room and each phrase, and the
// longest whole phrase that fits shows; until it knows, the line keeps its place unseen.
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { FittingLine } from '../FittingLine';
import { SectionRow } from '../SectionRow';
import { paletteV2 } from '../../../theme/v2';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

const LINES = ['No gaps since 31 August · usually every day', 'No gaps since 31 August', 'No gaps'];
const hidden = { includeHiddenElements: true };
const line = () => screen.getByTestId('line');
const opacity = () => (StyleSheet.flatten(line().props.style) as { opacity?: number }).opacity;
const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 18 } } });
const room = (width: number) => act(async () => fireEvent(screen.getByTestId('line-room'), 'layout', layout(width)));
/** The phone says how wide it draws each phrase: 6 pt a letter. */
const measured = (per = 6) =>
  act(async () => {
    for (const p of screen.getAllByTestId('line-phrase', hidden)) fireEvent(p, 'layout', layout((p.props.children as string).length * per));
  });

it.each([
  [300, LINES[0]],
  [258, LINES[0]],
  [257, LINES[1]],
  [138, LINES[1]],
  [137, LINES[2]],
  [42, LINES[2]],
])('[ACT-37] in %i pt: the longest phrase that fits, on one line', async (width, said) => {
  render(<FittingLine lines={LINES} color="#000" testID="line" />);
  await room(width);
  await measured();
  expect(line()).toHaveTextContent(said);
  expect(line().props.numberOfLines).toBe(1);
  expect(opacity()).toBeUndefined();
});

it('[ACT-37] until the phone has measured, the line keeps its place and shows nothing that may not stay', async () => {
  render(<FittingLine lines={LINES} color="#000" testID="line" />);
  expect(opacity()).toBe(0);
  await room(200);
  expect(opacity()).toBe(0);
  await measured();
  expect(opacity()).toBeUndefined();
  expect(line()).toHaveTextContent(LINES[1]);
});

it('[ACT-37] it follows: a larger text, a wider figure beside it, another range', async () => {
  const view = render(<FittingLine lines={LINES} color="#000" testID="line" />);
  await room(260);
  await measured();
  expect(line()).toHaveTextContent(LINES[0]);
  // The text grows (or turns bold): the phone draws each phrase wider.
  await measured(8);
  expect(line()).toHaveTextContent(LINES[1]);
  // The figure beside it grows.
  await room(100);
  expect(line()).toHaveTextContent(LINES[2]);
  // Another range: other phrases, measured in turn.
  await room(260);
  view.rerender(<FittingLine lines={['1 gap in 30 days · usually every day', '1 gap in 30 days', '1 gap']} color="#000" testID="line" />);
  expect(opacity()).toBe(0);
  await measured();
  expect(line()).toHaveTextContent('1 gap in 30 days · usually every day');
});

it('[ACT-37] one phrase needs no measuring, and VoiceOver hears the whole line whatever shows', async () => {
  render(<SectionRow title="Gaps" lines={LINES} figure="Today" unit="revised" onPress={jest.fn()} testID="row" />);
  await act(async () => fireEvent(screen.getByTestId('row-line-room'), 'layout', layout(50)));
  await act(async () => {
    for (const p of screen.getAllByTestId('row-line-phrase', hidden)) fireEvent(p, 'layout', layout((p.props.children as string).length * 6));
  });
  expect(screen.getByTestId('row-line')).toHaveTextContent('No gaps');
  expect(screen.getByTestId('row').props.accessibilityLabel).toBe('Gaps, Today revised, No gaps since 31 August · usually every day');
  // The measured phrases are nothing to anyone: not seen, not heard, not touched.
  expect(screen.queryByTestId('row-line-phrase')).toBeNull();
  screen.unmount();
  render(<FittingLine lines={['No gaps yet']} color="#000" testID="line" />);
  expect(opacity()).toBeUndefined();
  expect(screen.queryByTestId('line-phrase', hidden)).toBeNull();
});
