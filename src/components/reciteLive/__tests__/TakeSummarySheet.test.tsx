// The take's summary with screen readers and at the largest text (CLAUDE.md, UI traps): chrome stops growing at 1.4×
// and the Arabic word at 1.6×; from 1.3× a finding's word goes under its title instead of squeezing it; the summary is
// spoken once when it shows; a take that ran into another surah names the surah in each finding.
import React from 'react';
import { AccessibilityInfo, Dimensions, Modal, Text } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TakeSummarySheet, findingPlace, findingsLine, STACK_FINDINGS_AT } from '../TakeSummarySheet';
import { plainText } from '../../../lib/passages';
import type { Mark } from '../../../lib/reciteLive/contract';

const mockPalette = require('../../../theme/v2').paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));

const words = require('../../../lib/recite/__fixtures__/quranWords').quranWords();
const A23 = words.verseFirstWord(27, 23);
const Q1 = words.verseFirstWord(28, 1);

const wrong = (w: number, ayah: [number, number]): Mark => ({ id: `m${w}`, w, ayah, kind: 'word', sure: 'clear', heard: 'وَأُوهِيَتْ', heardExact: false });
/** A finding shown as its one word (a wrong word shows its phrase twice instead, RECITE-24). */
const skipped = (w: number, ayah: [number, number]): Mark => ({ id: `s${w}`, w, ayah, kind: 'skipped', sure: 'clear' });

let dims: jest.SpyInstance | null = null;
afterEach(() => {
  dims?.mockRestore();
  dims = null;
});

function show({ fontScale = 1, to = A23 + 20, marks = [wrong(A23 + 3, [27, 23])], check = true, serverLine = null as string | null } = {}) {
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
    <TakeSummarySheet
      visible
      check={check}
      words={words}
      from={A23}
      to={to}
      seconds={102}
      marks={marks}
      score={check ? { text: '96%', level: 'good' } : null}
      checkOwned
      onFinding={() => undefined}
      onCheck={() => undefined}
      onAgain={() => undefined}
      onDone={() => undefined}
      serverLine={serverLine}
    />
    </SafeAreaProvider>,
  );
}

const METRICS = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };
const flat = (c: unknown): string => (Array.isArray(c) ? c.map(flat).join('') : typeof c === 'string' || typeof c === 'number' ? String(c) : '');
/** Text that grows past `max` (an icon is a Text holding one private-use glyph). */
const grows = (max: number) =>
  screen
    .UNSAFE_getAllByType(Text)
    .filter((t) => flat(t.props.children).replace(/[-]/g, '').trim() !== '')
    .filter((t) => !(typeof t.props.maxFontSizeMultiplier === 'number' && t.props.maxFontSizeMultiplier <= max))
    .map((t) => flat(t.props.children));

describe('the findings line: two tiers (Majd, Nov 22 2026) [RECITE-2, RECITE-3]', () => {
  const m = (id: string, over: Partial<Mark>): Mark => ({ id, w: 1, ayah: [27, 23], kind: 'word', sure: 'clear', ...over });
  it('names a wrong haraka and a wrong letter apart, as mistakes, then what never counts', () => {
    expect(
      findingsLine([
        m('a', { kind: 'letter' }),
        m('b', { kind: 'harakat' }),
        m('c', { kind: 'harakat' }),
        m('d', { kind: 'tajweed', rule: 'ghunnah' }),
        m('e', { kind: 'harakat', sure: 'likely' }),
        m('f', { kind: 'word' }),
      ]),
    ).toBe('1 wrong word, 2 wrong harakat, 1 wrong letter, 1 not clear, 1 tajweed note (Beta)');
    // Before, a wrong letter read "1 harakat slip".
    expect(findingsLine([m('a', { kind: 'letter' })])).toBe('1 wrong letter');
  });

  it('a word corrected straight away has a line of its own, after the mistakes and before Not clear, never a wrong word [RECITE-33]', () => {
    expect(
      findingsLine([
        m('a', { kind: 'word', corrected: true }),
        m('b', { kind: 'word' }),
        m('c', { kind: 'harakat', sure: 'likely' }),
        m('d', { kind: 'word', corrected: true }),
      ]),
    ).toBe('1 wrong word, 2 corrected, 1 not clear');
    expect(findingsLine([m('a', { kind: 'word', corrected: true })])).toBe('1 corrected');
  });
});

describe('the take summary with screen readers and the largest text', () => {
  it('at normal sizes a finding’s Arabic word sits beside its title', () => {
    show({ fontScale: 1, marks: [skipped(A23 + 3, [27, 23])] });
    const rowText = screen.getByTestId('take-summary-finding-text');
    expect(within(rowText).queryByTestId('take-summary-finding-arabic')).toBeNull();
    expect(screen.getByTestId('take-summary-finding-arabic')).toBeTruthy();
  });

  it(`from ${STACK_FINDINGS_AT}× it goes under the title, so the title keeps its width`, () => {
    show({ fontScale: 3.1, marks: [skipped(A23 + 3, [27, 23])] });
    const rowText = screen.getByTestId('take-summary-finding-text');
    expect(within(rowText).getByTestId('take-summary-finding-arabic')).toBeTruthy();
  });

  it('chrome stops growing at 1.4×, the Arabic word at 1.6×', () => {
    show({ fontScale: 3.1, marks: [skipped(A23 + 3, [27, 23])] });
    const arabic = words.uthmani(A23 + 3);
    expect(grows(1.4).filter((t) => t !== arabic)).toEqual([]);
    expect(grows(1.6)).toEqual([]);
  });

  it('[RECITE-24] a wrong word with what was heard: Expected and Recited, each the phrase around it, as on its card', () => {
    show({ fontScale: 3.1 });
    const diff = screen.getByTestId('take-summary-finding-diff');
    expect(within(diff).getByText('Expected')).toBeTruthy();
    // What was heard isn't a real word here (heardExact false): "As heard", as on its card.
    expect(within(diff).getByText('As heard')).toBeTruthy();
    expect(flat(within(diff).getByTestId('mark-card-expected').props.children)).toBe(words.uthmani(A23 + 3));
    expect(flat(within(diff).getByTestId('mark-card-recited').props.children)).toBe('وَأُوهِيَتْ');
    // The phrase: two words either side, in its ayah.
    expect(within(diff).getAllByText(words.uthmani(A23 + 1), { exact: false }).length).toBeGreaterThan(0);
    // No single word beside it (the phrases cap their growth as on the card: MarkParts' own test).
    expect(screen.queryByTestId('take-summary-finding-arabic')).toBeNull();
  });

  it('[RECITE-24] a take of 2 pages or more says its mistakes per page beside the count; a shorter one doesn’t', () => {
    show();
    expect(flat(screen.getByTestId('take-summary-mistakes').props.children)).toBe('1 mistake');
    // One sheet at a time (SHEET-1): the first goes before the next opens.
    screen.unmount();
    dims?.mockRestore();
    // Pages 379 and 380 and a word of 381: two pages recited, three mistakes.
    const end = words.pageRange(words.pageOf(A23) + 2)[0];
    show({ to: end, marks: [wrong(A23 + 3, [27, 23]), wrong(A23 + 6, [27, 23]), wrong(A23 + 9, [27, 23])] });
    expect(flat(screen.getByTestId('take-summary-mistakes').props.children)).toBe('3 mistakes · 1.5 a page');
    expect(screen.getByLabelText('Score 96%, 3 mistakes · 1.5 a page')).toBeTruthy();
  });

  it('a finding says which page of which surah it is on', () => {
    expect(plainText(findingPlace(wrong(A23, [27, 23])))).toBe('An-Naml, 3rd page');
    expect(plainText(findingPlace(wrong(Q1, [28, 1])))).toBe('Al-Qasas, 1st page');
    show({ to: Q1 + 4, marks: [wrong(A23 + 3, [27, 23]), wrong(Q1, [28, 1])] });
    const titles = screen.getAllByTestId('take-summary-finding-title').map((t) => plainText(flat(t.props.children)));
    expect(titles).toEqual(['Wrong word · An-Naml, 3rd page', 'Wrong word · Al-Qasas, 1st page']);
    expect(screen.getAllByRole('button', { name: /Al-Qasas, 1st page\. Show it on the page/ })).toHaveLength(1);
  });

  it('the score is read as one: the score and the mistakes', () => {
    show();
    expect(screen.getByLabelText('Score 96%, 1 mistake')).toBeTruthy();
  });

  it('once on screen, the summary is spoken once: the passage, the time, the score (queued after the sheet’s own focus on iOS)', async () => {
    show();
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).not.toHaveBeenCalled();
    await act(async () => {
      for (const m of screen.UNSAFE_getAllByType(Modal)) if (m.props.visible !== false) m.props.onShow?.();
    });
    expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledTimes(1);
    const [said, opts] = (AccessibilityInfo.announceForAccessibilityWithOptions as jest.Mock).mock.calls[0];
    expect(said).toMatch(/^Your recitation\. An-Naml, 3rd page · start\. 1 minute 42 seconds\. 96%, 1 mistake$/);
    expect(opts).toEqual({ queue: true });
  });

  it('[PREM-1] no line about Premium or test data after a take (Majd, Nov 21 2026: nothing in the face)', () => {
    show();
    expect(screen.queryByTestId('take-summary-premium')).toBeNull();
    expect(screen.queryByText(/early access|test data|nobody listens/i)).toBeNull();
  });

  it('following along (no Check): the passage and the time, no score', async () => {
    show({ check: false, marks: [] });
    await act(async () => {
      for (const m of screen.UNSAFE_getAllByType(Modal)) if (m.props.visible !== false) m.props.onShow?.();
    });
    const [said] = (AccessibilityInfo.announceForAccessibilityWithOptions as jest.Mock).mock.calls.at(-1)!;
    expect(said).toMatch(/^Your recitation\. An-Naml, 3rd page · start\. 1 minute 42 seconds$/);
  });

  it('“not clear” findings come last, each saying it isn’t counted, and the mistakes leave them out', () => {
    const unclear: Mark = { id: 'u', w: A23 + 1, ayah: [27, 23], kind: 'harakat', sure: 'likely' };
    show({ marks: [unclear, wrong(A23 + 3, [27, 23])] });
    const titles = screen.getAllByTestId('take-summary-finding-title').map((t) => plainText(flat(t.props.children)));
    expect(titles).toEqual(['Wrong word · An-Naml, 3rd page', 'Not clear · An-Naml, 3rd page']);
    expect(screen.getByText('Say it more clearly. Not counted in the score.')).toBeTruthy();
    expect(screen.getByText('1 wrong word, 1 not clear')).toBeTruthy();
    expect(screen.getByLabelText('Score 96%, 1 mistake')).toBeTruthy();
  });

  it('each finding: a flat swatch of its colour by its name, and its word in ink on its highlight; no round marks (Majd, Nov 15 2026)', () => {
    const p = mockPalette;
    show({
      marks: [
        wrong(A23 + 3, [27, 23]),
        { id: 'h', w: A23 + 5, ayah: [27, 23], kind: 'harakat', sure: 'clear', slip: { expected: 'ٍ', heard: 'ٌّ' } },
        { id: 't', w: A23 + 6, ayah: [27, 23], kind: 'tajweed', rule: 'qalqalah', sure: 'clear' },
        { id: 'x', w: A23 + 7, ayah: [27, 23], kind: 'added', sure: 'clear', heard: 'وَ' },
      ],
    });
    const style = (el: { props: { style?: unknown } }) => Object.assign({}, ...[el.props.style].flat(3).filter(Boolean));
    expect(screen.getAllByTestId('take-summary-swatch-word').map((e) => style(e).backgroundColor)).toEqual([p.markWord, p.markWord]);
    expect(style(screen.getByTestId('take-summary-swatch-slip')).backgroundColor).toBe(p.markSlip);
    expect(style(screen.getByTestId('take-summary-swatch-tajweed')).backgroundColor).toBe(p.markTajweed);
    // Flat and small: never a disc.
    const swatch = style(screen.getByTestId('take-summary-swatch-slip'));
    expect(swatch.borderRadius).toBeLessThan((swatch.width as number) / 2);
    // The kind is spelled out beside it.
    expect(screen.getByText(/^Extra word · An.Naml, 3rd.page$/)).toBeTruthy();
    expect(screen.getByText('1 wrong word, 1 extra, 1 wrong haraka, 1 tajweed note (Beta)')).toBeTruthy();
    // The word in ink on its colour, as on the page (the wrong word's, said, on its colour in its phrase: RECITE-24).
    expect(screen.getAllByTestId('take-summary-finding-highlight').map((e) => style(e).backgroundColor)).toEqual([p.markSlip, p.markTajweed, p.markWord]);
    expect(style(screen.getAllByTestId('take-summary-finding-arabic')[0]).color).toBe(p.text);
    expect(style(screen.getByTestId('mark-card-recited')).backgroundColor).toBe(p.markWord);
  });

  it('Recite again and Done are pinned under the findings, never at the end of a long scroll (an SE at the largest text)', () => {
    show({ fontScale: 3.1, marks: Array.from({ length: 8 }, (_, i) => wrong(A23 + i, [27, 23])) });
    const { ScrollView } = require('react-native');
    const scroll = screen.UNSAFE_getByType(ScrollView);
    expect(screen.getByTestId('take-summary-done')).toBeTruthy();
    expect(within(scroll).queryByTestId('take-summary-done')).toBeNull();
    expect(within(scroll).queryByTestId('take-summary-again')).toBeNull();
    // The findings scroll.
    expect(within(scroll).getAllByTestId('take-summary-finding-word')).toHaveLength(8);
  });
});

describe('where a slip went (`into`, Majd said yes Nov 15 2026)', () => {
  const into = { w: A23 + 40, ayah: [27, 16] as [number, number] };
  const marks = [{ ...wrong(A23 + 3, [27, 23]), kind: 'skipped' as const, into }, wrong(A23 + 6, [27, 23])];
  const render2 = (props: { onInto?: (i: unknown) => void; check?: boolean; marks?: Mark[] }) =>
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <TakeSummarySheet
          visible
          check={props.check ?? true}
          words={words}
          from={A23}
          to={A23 + 20}
          seconds={60}
          marks={props.marks ?? marks}
          score={{ text: '90%', level: 'good' }}
          checkOwned
          onFinding={() => undefined}
          onInto={props.onInto}
          onCheck={() => undefined}
          onAgain={() => undefined}
          onDone={() => undefined}
        />
      </SafeAreaProvider>,
    );

  it('a line for each, before the findings; a tap opens that ayah', () => {
    const onInto = jest.fn();
    render2({ onInto });
    const rows = screen.getAllByTestId('take-summary-into');
    expect(rows).toHaveLength(1);
    expect(plainText(flat(within(rows[0]).UNSAFE_getAllByType(Text).map((t) => t.props.children)))).toMatch(/^You continued with An.Naml 27:16, a similar ayah$/);
    expect(rows[0].props.accessibilityLabel).toMatch(/An.Naml, ayah 16, a similar ayah\. Show it in the reader$/);
    fireEvent.press(rows[0]);
    expect(onInto).toHaveBeenCalledWith(into);
    // The findings are all still there.
    expect(screen.getAllByTestId(/take-summary-finding-(word|skipped)/)).toHaveLength(2);
  });

  it('a mark taken off takes its line with it (it is in the Removed list, not the marks)', () => {
    render2({ onInto: jest.fn(), marks: [wrong(A23 + 6, [27, 23])] });
    expect(screen.queryByTestId('take-summary-into')).toBeNull();
  });

  it('none following along', () => {
    render2({ onInto: jest.fn(), check: false });
    expect(screen.queryByTestId('take-summary-into')).toBeNull();
  });

  it('none without a way to open it', () => {
    render2({});
    expect(screen.queryByTestId('take-summary-into')).toBeNull();
  });
});

describe('[RMEM-8] a finished take’s summary opened again from its card', () => {
  function showPast(over: Partial<React.ComponentProps<typeof TakeSummarySheet>> = {}) {
    dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale: 1 });
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <TakeSummarySheet
          visible
          check
          words={words}
          from={A23}
          to={A23 + 20}
          seconds={102}
          marks={[]}
          score={{ text: '100%', level: 'good' }}
          checkOwned
          when="Yesterday, 7:51 PM · page hidden"
          recitedToday={false}
          onFinding={() => undefined}
          onCheck={() => undefined}
          onDone={() => undefined}
          onRecited={() => undefined}
          {...over}
        />
      </SafeAreaProvider>,
    );
  }

  it('says when it was first; has no Recite again, so Done is the main button; links to its own day', () => {
    showPast();
    expect(screen.getByTestId('take-summary-when').props.children).toBe('Yesterday, 7:51 PM · page hidden');
    expect(screen.queryByTestId('take-summary-again')).toBeNull();
    expect(screen.getByTestId('take-summary-done')).toBeTruthy();
    expect(within(screen.getByTestId('take-summary-recited')).getByText(/Its day in Activity/)).toBeTruthy();
  });

  it('[RECITE-7] offers no take over its mistakes; it has the words peeked and Removed it kept', () => {
    const m = wrong(A23 + 3, [27, 23]);
    showPast({
      marks: [m],
      peeked: [{ ayah: [27, 24], words: [A23 + 25] }],
      removed: [{ ...m, id: 'gone', w: A23 + 5 }],
      onPutBack: () => undefined,
    });
    expect(screen.queryByTestId('take-summary-drill')).toBeNull();
    expect(screen.queryByText('Recite the mistakes again')).toBeNull();
    expect(screen.getByTestId('take-summary-peeked-row')).toBeTruthy();
    expect(screen.getByTestId('take-summary-removed-toggle')).toBeTruthy();
  });

  it('right after a take there is no such line, and Recite again is there', () => {
    show();
    expect(screen.queryByTestId('take-summary-when')).toBeNull();
    expect(screen.getByTestId('take-summary-again')).toBeTruthy();
  });
});

describe('[ONDEV-5] a take checked on the server says so, and why (Majd, Dec 6 2026: "there\'s no way to rly know")', () => {
  const LINE = 'Checked on the server: the model is still downloading to this phone.';

  it('shows the line under the take, and speaks it with the summary', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined);
    show({ serverLine: LINE });
    expect(screen.getByTestId('take-summary-server')).toHaveTextContent(LINE);
    await act(async () => {
      screen.UNSAFE_getByType(Modal).props.onShow?.();
    });
    expect(announce.mock.calls.map((c) => c[0]).join(' ')).toContain(LINE);
    announce.mockRestore();
  });

  it('a take on the phone has no such line', () => {
    show();
    expect(screen.queryByTestId('take-summary-server')).toBeNull();
  });
});

describe('grading the checker in the summary (Revisely Dev’s Testing) [RECITE-39]', () => {
  const marks = [wrong(A23 + 3, [27, 23]), skipped(A23 + 6, [27, 23])];
  function graded({ during = false, onVerdict = jest.fn(), truth = null as import('../../../lib/reciteMemory/truth').TakeTruth | null, fontScale = 1 } = {}) {
    dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 375, height: 667, scale: 2, fontScale });
    render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <TakeSummarySheet
          visible
          check
          words={words}
          from={A23}
          to={A23 + 20}
          seconds={102}
          marks={marks}
          score={{ text: '96%', level: 'good' }}
          checkOwned
          onFinding={() => undefined}
          onCheck={() => undefined}
          onAgain={() => undefined}
          onDone={() => undefined}
          during={during}
          truth={truth}
          onVerdict={onVerdict}
        />
      </SafeAreaProvider>,
    );
    return onVerdict;
  }

  it('each finding has Right and Wrong; a tap answers, a tap on the answer given takes it back; the head counts them', () => {
    const onVerdict = graded({ truth: { marks: [{ id: `m${A23 + 3}`, v: 'right', at: 1 }], missed: [{ w: A23 + 9, kind: 'letter', at: 2 }] } });
    expect(screen.getAllByTestId('take-summary-truth-pair', { includeHiddenElements: true })).toHaveLength(2);
    expect(flat(screen.getByTestId('take-summary-graded', { includeHiddenElements: true }).props.children)).toBe(
      'Graded 1 of 2 · 1 missed noted · Missed one? Tap its word on the page.',
    );
    const right = screen.getAllByTestId('take-summary-truth-right', { includeHiddenElements: true });
    expect(right[0].props.accessibilityState).toEqual({ selected: true });
    expect(right[0].props.accessibilityLabel).toBe('Right: Wrong word was a real mistake');
    fireEvent.press(right[0]);
    expect(onVerdict).toHaveBeenLastCalledWith(`m${A23 + 3}`, null);
    fireEvent.press(screen.getAllByTestId('take-summary-truth-wrong', { includeHiddenElements: true })[1]);
    expect(onVerdict).toHaveBeenLastCalledWith(`s${A23 + 6}`, 'wrong');
    // With VoiceOver the row is one button: Right and Wrong are its actions.
    const row = screen.getByTestId('take-summary-finding-skipped', { includeHiddenElements: true });
    expect(row.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual(['Right', 'Wrong']);
    fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'right' } });
    expect(onVerdict).toHaveBeenLastCalledWith(`s${A23 + 6}`, 'right');
  });

  it('never while the take still runs, and never without a way to answer', () => {
    graded({ during: true });
    expect(screen.queryByTestId('take-summary-truth-pair', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('take-summary-graded', { includeHiddenElements: true })).toBeNull();
    screen.unmount();
    show();
    expect(screen.queryByTestId('take-summary-truth-pair', { includeHiddenElements: true })).toBeNull();
  });

  it('at the largest text its words stop growing with the chrome’s', () => {
    graded({ fontScale: 3.1 });
    expect(grows(1.4).filter((s) => s === 'Right' || s === 'Wrong')).toEqual([]);
  });
});

describe('[RECITE-11] after Stop, “Checking your recitation…” in the summary’s own sheet (Majd, Dec 7 2026)', () => {
  const sheet = (checking: { since: number; budgetMs: number } | null, onSkip = jest.fn(), onDone = jest.fn()) => (
    <SafeAreaProvider initialMetrics={METRICS}>
      <TakeSummarySheet
        visible
        checking={checking}
        onSkip={onSkip}
        check
        words={words}
        from={A23}
        to={A23 + 20}
        seconds={102}
        marks={[wrong(A23 + 3, [27, 23])]}
        score={{ text: '96%', level: 'good' }}
        checkOwned
        onFinding={() => undefined}
        onCheck={() => undefined}
        onDone={onDone}
      />
    </SafeAreaProvider>
  );

  it('says what is happening, what was recited and where the summary waits; Skip, or closing it, is Skip, never Done', async () => {
    const onSkip = jest.fn();
    const onDone = jest.fn();
    render(sheet({ since: Date.now(), budgetMs: 5000 }, onSkip, onDone));
    expect(screen.getByTestId('take-checking-title')).toHaveTextContent('Checking your recitation…');
    expect(plainText(String(screen.getByTestId('take-checking-passage').props.children))).toMatch(/^An-Naml, 3rd page · start · 1:42$/);
    expect(screen.getByTestId('take-checking-later')).toHaveTextContent('It waits in the bar, and in today’s Recited.');
    // Nothing of the summary yet: no score, no findings, no ⋯.
    expect(screen.queryByTestId('take-summary-score')).toBeNull();
    expect(screen.queryByTestId('take-summary-more')).toBeNull();
    expect(screen.getByLabelText('Skip. See the summary later')).toBeTruthy();
    fireEvent.press(screen.getByTestId('take-summary-skip'));
    expect(onSkip).toHaveBeenCalledTimes(1);
    await act(async () => {
      screen.UNSAFE_getByType(Modal).props.onRequestClose?.();
    });
    expect(onSkip).toHaveBeenCalledTimes(2);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('is said once as it comes up, and the summary is said when it takes its place', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined);
    render(sheet({ since: Date.now(), budgetMs: 5000 }));
    await act(async () => {
      screen.UNSAFE_getByType(Modal).props.onShow?.();
    });
    expect(announce.mock.calls.map((c) => c[0])).toEqual(['Checking your recitation…']);
    screen.rerender(sheet(null));
    await act(async () => undefined);
    expect(screen.getByTestId('take-summary-score')).toHaveTextContent('96%');
    expect(announce.mock.calls).toHaveLength(2);
    expect(announce.mock.calls[1][0]).toMatch(/^Your recitation\. An-Naml, 3rd page · start\. 1 minute 42 seconds\. 96%, 1 mistake$/);
    announce.mockRestore();
  });
});
