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
import { i18n } from '../../../i18n';
import { find, tooWide, type HostNode } from '../../../../jest/staticFit';

const mockPalette = require('../../../theme/v2').paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const A23 = words.verseFirstWord(27, 23);
const A24end = words.verseRange(27, 24)[1] - 1;
const METRICS = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };

const wrong = (w: number): Mark => ({ id: `m${w}`, w, ayah: [27, 23], kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false });
const haraka = (w: number): Mark => ({ id: `h${w}`, w, ayah: [27, 24], kind: 'harakat', sure: 'clear', heard: 'شَيْءٌ', heardExact: false });
const history = [{ take: { id: 'old' } as never, when: 'Yesterday', score: '97%', level: 'warn' as const, detail: '3 mistakes', label: 'Yesterday' }];

function show(marks: Mark[], onePage = true, more: Record<string, unknown> = {}, dims = { width: 375, fontScale: 1 }) {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: dims.width, height: 667, scale: 2, fontScale: dims.fontScale });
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
    ...more,
  };
  const ui = (p: typeof props) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <TakeSummarySheet {...p} />
    </SafeAreaProvider>
  );
  const { rerender } = render(ui(props));
  // The extra props too (`more`: onPutBack, onPeeked, onInto…), as the test passed them.
  const again = (next: Record<string, unknown>) => rerender(ui({ ...props, ...next }));
  return { ...props, again } as typeof props & { again: typeof again } & Record<string, jest.Mock>;
}

const layOut = () =>
  act(() => {
    screen.getByTestId('take-summary-strip').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 26 } } });
  });
const titles = () => screen.queryAllByTestId('take-summary-finding-title').map((el) => ([el.props.children].flat() as unknown[]).join(''));
const step = () => ([screen.getByTestId('take-summary-step').props.children].flat() as unknown[]).join('');

afterEach(async () => {
  await i18n.changeLanguage('en');
  jest.restoreAllMocks();
});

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

  it('a mark taken off is a step: a grey dot crossed through, its card says so with Put back; put back, it is a finding still on show', () => {
    const slip = haraka(A24end - 2);
    const props = show([wrong(A23 + 3)], true, { removed: [slip], onPutBack: jest.fn() });
    layOut();
    expect(screen.getAllByTestId(/^take-summary-strip-dot/)).toHaveLength(1);
    expect(screen.getByTestId('take-summary-strip-removed').props.accessibilityLabel).toBe('Marked not a mistake: Wrong haraka');
    expect(screen.queryByTestId('take-summary-removed-toggle')).toBeNull();
    expect(step()).toBe('1 of 2');
    fireEvent.press(screen.getByTestId('take-summary-step-next'));
    expect(step()).toBe('2 of 2');
    expect(titles()).toEqual([]);
    expect(screen.getByTestId('take-summary-removed-harakat')).toBeTruthy();
    expect(screen.getByTestId('take-summary-removed-note').props.children).toBe('Marked not a mistake');
    expect(screen.getByTestId('take-summary-strip-removed-on')).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-put-back'));
    expect(props.onPutBack).toHaveBeenCalledWith(slip.id);
    // The take with it again: a finding where it was, still the one on show.
    props.again({ marks: [wrong(A23 + 3), slip], removed: [] });
    expect(step()).toBe('2 of 2');
    expect(titles()).toEqual([expect.stringMatching(/^Wrong haraka/)]);
    expect(screen.getAllByTestId(/^take-summary-strip-dot/)).toHaveLength(2);
    expect(screen.queryByTestId('take-summary-strip-removed')).toBeNull();
  });

  it('a peek is a step: a grey ring, its card the words peeked, a tap shows them; the first finding is on show at the start', () => {
    const props = show([wrong(A23 + 3)], true, { peeked: [{ ayah: [27, 23], words: [A23, A23 + 1] }], onPeeked: jest.fn() });
    layOut();
    expect(screen.getByTestId('take-summary-strip-peeked').props.accessibilityLabel).toBe('2 words peeked');
    expect(step()).toBe('2 of 2');
    expect(titles()).toEqual([expect.stringMatching(/^Wrong word/)]);
    expect(screen.queryByTestId('take-summary-peeked-row')).toBeNull();
    fireEvent.press(screen.getByTestId('take-summary-step-previous'));
    expect(step()).toBe('1 of 2');
    expect(titles()).toEqual([]);
    fireEvent.press(screen.getByTestId('take-summary-peeked-row'));
    expect(props.onPeeked).toHaveBeenCalledWith(A23);
  });

  it('a slip into a similar ayah says where it went on its own finding’s card, never above the findings', () => {
    const into = { ...wrong(A23 + 3), into: { w: words.verseFirstWord(27, 30), ayah: [27, 30] as [number, number] } };
    const props = show([into, haraka(A24end - 2)], true, { onInto: jest.fn() });
    expect(screen.getAllByTestId('take-summary-into')).toHaveLength(1);
    fireEvent.press(screen.getByTestId('take-summary-into'));
    expect(props.onInto).toHaveBeenCalledWith(into.into);
    fireEvent.press(screen.getByTestId('take-summary-step-next'));
    expect(screen.queryByTestId('take-summary-into')).toBeNull();
  });

  it('the words this take cleared are named in the passage’s line, never a row of their own', () => {
    const memory = { cleared: ['وَأُوتِيَتْ'], trend: [0.97, 0.99], line: 'Up from 97% on Mon · 2 takes' };
    show([wrong(A23 + 3)], true, { memory, onProgress: jest.fn() });
    expect(screen.queryByTestId('take-summary-cleared')).toBeNull();
    expect(screen.getByTestId('take-summary-progress-cleared')).toBeTruthy();
    expect(screen.getByTestId('take-summary-progress').props.accessibilityLabel).toMatch(/1 cleared from the page\. وَأُوتِيَتْ$/);
  });

  it('the head under the passage: two lines at most, the take’s, then its notes in one paragraph, unfinished first; no peeked line', () => {
    const server = 'Checked on the server: the model is still downloading to this phone.';
    show([wrong(A23 + 3)], true, {
      spotTest: { pages: 1, finished: true },
      peeked: [{ ayah: [27, 23], words: [A23] }],
      unfinished: true,
      serverLine: server,
      onVerdict: jest.fn(),
      truth: null,
    });
    expect(screen.getByTestId('take-summary-line')).toHaveTextContent('Test · 1 page · Finished · 1 wrong word');
    expect(screen.getByTestId('take-summary-notes')).toHaveTextContent(
      `The end of this take wasn’t checked. What it found before then is kept. ${server} Graded 0 of 1 · Missed one? Tap its word on the page.`,
    );
    // Each note keeps its own name, inside the one paragraph.
    for (const id of ['take-summary-unfinished', 'take-summary-server', 'take-summary-graded']) expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.queryByTestId('take-summary-peeked')).toBeNull();
  });

  it('a plain take’s head: its findings alone, no notes', () => {
    show([wrong(A23 + 3), haraka(A24end - 2)]);
    expect(screen.getByTestId('take-summary-line')).toHaveTextContent('1 wrong word, 1 wrong haraka');
    expect(screen.queryByTestId('take-summary-notes')).toBeNull();
  });

  it('off (the default): the head’s lines one under another, as before', () => {
    show([wrong(A23 + 3)], false, { spotTest: { pages: 1, finished: true }, peeked: [{ ayah: [27, 23], words: [A23] }], unfinished: true });
    expect(screen.queryByTestId('take-summary-line')).toBeNull();
    expect(screen.queryByTestId('take-summary-notes')).toBeNull();
    expect(screen.getByTestId('take-summary-peeked')).toHaveTextContent('1 word peeked');
    expect(screen.getByTestId('take-summary-spot-test')).toHaveTextContent('Test · 1 page · Finished');
  });

  it('off (the default): Peeked, Removed, the similar ayah and the cleared words keep their rows', () => {
    const memory = { cleared: ['وَأُوتِيَتْ'], trend: [0.97, 0.99], line: 'Up from 97% on Mon · 2 takes' };
    const into = { ...wrong(A23 + 3), into: { w: words.verseFirstWord(27, 30), ayah: [27, 30] as [number, number] } };
    show([into], false, { removed: [haraka(A24end - 2)], onPutBack: jest.fn(), peeked: [{ ayah: [27, 23], words: [A23] }], onPeeked: jest.fn(), onInto: jest.fn(), memory, onProgress: jest.fn() });
    expect(screen.getByTestId('take-summary-removed-toggle')).toBeTruthy();
    expect(screen.getByTestId('take-summary-peeked-row')).toBeTruthy();
    expect(screen.getByTestId('take-summary-into')).toBeTruthy();
    expect(screen.getByTestId('take-summary-cleared')).toBeTruthy();
    expect(screen.queryByTestId('take-summary-progress-cleared')).toBeNull();
  });

  it('off (the default): the summary as before, every finding listed', () => {
    show([wrong(A23 + 3), haraka(A24end - 2)], false);
    expect(screen.queryByTestId('take-summary-strip')).toBeNull();
    expect(titles()).toHaveLength(2);
    expect(screen.getByTestId('take-summary-again')).toBeTruthy();
  });
});

const PHONES = { SE: 375, 'Pro Max': 440 } as const;
const SIZES = { usual: 1, largest: 3.12 } as const;
describe.each(Object.keys(PHONES) as (keyof typeof PHONES)[])('[RECITE-44] the steps on an %s', (phone) => {
  describe.each(['en', 'ar'] as const)('in %s', (lang) => {
    it.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('at the %s text: no word of the head, a mark taken off, a peek or the cleared words is wider than its room', async (size) => {
      await i18n.changeLanguage(lang);
      const memory = { cleared: ['وَأُوتِيَتْ', 'مِن', 'كُلِّ', 'شَيْءٍ'], trend: [0.97, 0.99], line: 'Up from 97% on Mon 2 Nov · 12 takes' };
      const props = show([wrong(A23 + 3)], true, { removed: [haraka(A24end - 2)], onPutBack: jest.fn(), peeked: [{ ayah: [27, 23], words: [A23, A23 + 1, A23 + 2] }], onPeeked: jest.fn(), memory, onProgress: jest.fn(), spotTest: { pages: 0.5, finished: false }, unfinished: true, serverLine: 'Checked on the server: this phone has no room for the model.' }, { width: PHONES[phone], fontScale: SIZES[size] });
      const fits = (testID: string) => {
        const node = find(screen.toJSON() as unknown as HostNode, testID);
        expect(node).not.toBeNull();
        expect(tooWide(node!, PHONES[phone], SIZES[size])).toEqual([]);
      };
      fits('take-summary-progress');
      fits('take-summary-line');
      fits('take-summary-notes');
      fireEvent.press(screen.getByTestId('take-summary-step-next'));
      fits('take-summary-removed-harakat');
      fireEvent.press(screen.getByTestId('take-summary-step-previous'));
      fireEvent.press(screen.getByTestId('take-summary-step-previous'));
      fits('take-summary-peeked-row');
      expect(props.onPutBack).not.toHaveBeenCalled();
    });
  });
});
