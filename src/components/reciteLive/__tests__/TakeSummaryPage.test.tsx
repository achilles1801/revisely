// [RECITE-44] A take's summary on one page (Revisely Dev; Settings → Testing "Summary on one page", off unless turned on): the
// take drawn as a strip with its findings as dots, one finding at a time (‹ › or a tap on its dot), the passage's history
// behind its line, Done the one button and the rest in ⋯ (Majd's bar: "i shouldn't open it and feel like there's 100
// different compartments").
import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TakeSummarySheet } from '../TakeSummarySheet';
import type { Mark } from '../../../lib/reciteLive/contract';

const mockPalette = require('../../../theme/v2').paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const A23 = words.verseFirstWord(27, 23);
const A24end = words.verseRange(27, 24)[1] - 1;
const METRICS = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };

const wrong = (w: number): Mark => ({ id: `m${w}`, w, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false });
const haraka = (w: number): Mark => ({ id: `h${w}`, w, ayah: [27, 24], kind: 'harakat', sure: 'clear', heard: 'شَيْءٌ', heardExact: false });
const history = [{ take: { id: 'old' } as never, when: 'Yesterday', score: '97%', level: 'warn' as const, detail: '3 mistakes', label: 'Yesterday' }];

function show(marks: Mark[], onePage = true) {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });
  const props = {
    visible: true,
    check: true,
    words,
    from: A23,
    to: A24end,
    seconds: 40,
    marks,
    score: { text: '98.5%', level: 'warn' as const },
    onePage,
    checkOwned: true,
    onFinding: jest.fn(),
    onCheck: jest.fn(),
    onAgain: jest.fn(),
    onAskRevo: jest.fn(),
    onRecited: jest.fn(),
    onDelete: jest.fn(),
    onDone: jest.fn(),
    history,
  };
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <TakeSummarySheet {...props} />
    </SafeAreaProvider>,
  );
  return props;
}

const layOut = () =>
  act(() => {
    screen.getByTestId('take-summary-strip').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 26 } } });
  });
const titles = () => screen.queryAllByTestId('take-summary-finding-title').map((el) => ([el.props.children].flat() as unknown[]).join(''));
const step = () => ([screen.getByTestId('take-summary-step').props.children].flat() as unknown[]).join('');

afterEach(() => jest.restoreAllMocks());

describe('[RECITE-44] the summary on one page', () => {
  it('the strip under the head, its findings as dots; one finding at a time, the first in the take', () => {
    show([haraka(A24end - 2), wrong(A23 + 3)]);
    layOut();
    expect(screen.getAllByTestId(/take-summary-strip-dot/)).toHaveLength(2);
    expect(screen.getByTestId('take-summary-strip-dot-on')).toBeTruthy();
    expect(titles()).toEqual([expect.stringMatching(/^Wrong word/)]);
    expect(step()).toBe('1 of 2');
  });

  it('› and ‹ step through them; a tap on a dot shows its finding', () => {
    show([wrong(A23 + 3), haraka(A24end - 2)]);
    layOut();
    fireEvent.press(screen.getByTestId('take-summary-step-next'));
    expect(step()).toBe('2 of 2');
    expect(titles()).toEqual([expect.stringMatching(/^Wrong haraka/)]);
    fireEvent.press(screen.getByTestId('take-summary-step-next'));
    expect(step()).toBe('1 of 2');
    fireEvent.press(screen.getByTestId('take-summary-step-previous'));
    expect(step()).toBe('2 of 2');
    fireEvent.press(screen.getAllByTestId('take-summary-strip-dot')[0]);
    expect(titles()).toEqual([expect.stringMatching(/^Wrong word/)]);
  });

  it('Done is the one button; Recite again, Ask Revo and In today’s Recited are in ⋯ with Delete; no history list', () => {
    const props = show([wrong(A23 + 3)]);
    expect(screen.queryByTestId('take-summary-again')).toBeNull();
    expect(screen.queryByTestId('take-summary-ask-revo')).toBeNull();
    expect(screen.queryByTestId('take-summary-recited')).toBeNull();
    expect(screen.queryByTestId('take-summary-history')).toBeNull();
    expect(screen.queryByTestId('take-summary-stepper')).toBeNull();
    fireEvent.press(screen.getByTestId('take-summary-more'));
    for (const label of ['Recite again', 'Ask Revo about this take', 'In today’s Recited', 'Delete this take']) expect(screen.getByText(label)).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-done'));
    expect(props.onDone).toHaveBeenCalled();
  });

  it('no findings: the line whole in the clean colour, no dots', () => {
    show([]);
    layOut();
    expect(screen.queryAllByTestId(/take-summary-strip-dot/)).toHaveLength(0);
    const { StyleSheet } = require('react-native');
    for (const line of screen.getAllByTestId('take-summary-strip-line')) expect(StyleSheet.flatten(line.props.style).backgroundColor).toBe(mockPalette.good);
  });

  it('off (the default): the summary as before, every finding listed', () => {
    show([wrong(A23 + 3), haraka(A24end - 2)], false);
    expect(screen.queryByTestId('take-summary-strip')).toBeNull();
    expect(titles()).toHaveLength(2);
    expect(screen.getByTestId('take-summary-again')).toBeTruthy();
  });
});
