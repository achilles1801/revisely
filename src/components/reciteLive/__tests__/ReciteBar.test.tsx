// The take's bar: the time steps aside where no word fits beside it (RECITE-34), and the line that explains opens its
// whole sentence on a tap (RECITE-31).
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { clockAside, fitSize, linesFor, noteFitsBeside, ReciteBar, undoStandsAlone, wholeLinePlace, WORD_ROOM } from '../ReciteBar';
import { forgetBarWidthsForTests } from '../BarWords';
import { textWidth } from '../../../../jest/textWidth';

let mockIsDark = false;
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2 } = jest.requireActual('../../../theme/v2');
  return { useTheme: () => ({ palette: paletteV2(mockIsDark, 'indigo'), isDark: mockIsDark }) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));

/** How far the bar's texts grow here (Jest's text size is twice the usual, past the limit). */
const G = 1.2;
const all = { includeHiddenElements: true };
beforeEach(() => forgetBarWidthsForTests());
const NOTE = 'Amber: a wrong haraka or letter, or not clear. Tap a mark to see.';
const WORDS = [
  { w: 1, text: 'يَسْجُدُونَ', tone: 'said' as const },
  { w: 2, text: 'لِلشَّمْسِ', tone: 'current' as const },
];
type Props = React.ComponentProps<typeof ReciteBar>;
const bar = (over: Partial<Props> = {}) => (
  <ReciteBar
    hidden
    onToggleHidden={jest.fn()}
    onNextWord={jest.fn()}
    onWholeAyah={jest.fn()}
    score={{ text: '98.5%', level: 'warn' }}
    seconds={20}
    recording
    words={WORDS}
    status="Listening…"
    phase="live"
    onPause={jest.fn()}
    onResume={jest.fn()}
    onStop={jest.fn()}
    onClose={jest.fn()}
    surface={{ background: '#F7F7F8', border: '#E5E7EB' }}
    {...over}
  />
);
/** The bar as laid out: the room between the score and Pause, and the time's own width. */
function laidOut(middle: number, time: number) {
  const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 30 } } });
  fireEvent(screen.getByTestId('recite-middle', all), 'layout', layout(middle));
  fireEvent(screen.getByTestId('recite-clock', all), 'layout', layout(time));
}
const clockShown = () => StyleSheet.flatten(screen.getByTestId('recite-clock', all).props.style).display !== 'none';
const said = () => ['current', 'said'].filter((tone) => screen.queryByTestId(`recite-word-${tone}`, all) != null);

describe('[RECITE-34] the clock and the words', () => {
  // The room between the score and Pause and the clock's own, with the page hidden and a score, measured on the redesign
  // audit's captures (Nov 29 2026; the Pro's from the Pro Max's, 38 pt wider). Ten minutes in, the clock is 8 pt wider.
  it.each([
    ['an SE', 56.5, 43.5, true],
    ['a Pro', 84, 43, true],
    ['a Pro, at 100%', 89, 43, true],
    ['a Pixel 6', 100, 39.5, false],
    ['a Pixel 6, ten minutes in', 100, 47.5, true],
    ['a Pro Max', 122, 43, false],
    ['a Pro Max at the largest text', 114, 49, false],
    ['a Pro Max at the largest text, ten minutes in', 114, 59, true],
  ])('page hidden on %s (%d pt, the clock %d)', (_, middle, time, aside) => {
    // During a take the time stays, whatever the room (Majd, Dec 11 2026: "I can't actually see the time that's being
    // elapsed"); the words have what is left beside it. Once it is done, the time steps aside as it did.
    render(bar());
    laidOut(middle, time);
    expect(clockShown()).toBe(true);
    expect(screen.getByTestId('recite-words-place', all)).toBeTruthy();
    expect(clockAside(middle, time)).toBe(aside);
  });

  it('the page shown, an SE and a 360 pt phone keep the clock and both words, at the largest text too', () => {
    for (const [middle, time] of [[132, 43.5], [117, 43.5], [124, 49], [109, 49]]) expect(clockAside(middle, time)).toBe(false);
  });

  it('no word of the Qur’an is under 11 pt beside the time, and the time doesn’t come and go with the words', () => {
    // The widest is 83 pt at 20 (CoreText, Amiri). One room decides, whatever the words are.
    expect((20 * WORD_ROOM) / 83).toBeGreaterThanOrEqual(11);
    expect(clockAside(100, 100 - 10 - WORD_ROOM)).toBe(false);
  });

  it('a wider clock is measured: 100 minutes', () => {
    expect(clockAside(100, 100 - 10 - WORD_ROOM)).toBe(false);
    expect(clockAside(100, 100 - 10 - WORD_ROOM + 1)).toBe(true);
  });

  it('the page shown again, or the score gone: the clock is back with both words', () => {
    // Stopped (the time steps aside for the words then, as it did).
    const view = render(bar({ phase: 'checking' }));
    laidOut(55, 40);
    expect(clockShown()).toBe(false);
    view.rerender(bar({ phase: 'checking', hidden: false }));
    // Away it has no size: what it was is kept.
    laidOut(131, 0);
    expect(clockShown()).toBe(true);
    expect(said()).toEqual(['current', 'said']);
  });

  it('before anything is laid out the clock shows, as it always did', () => {
    render(bar());
    expect(clockShown()).toBe(true);
    expect(said()).toEqual(['current', 'said']);
  });

  it('what VoiceOver reads keeps the time and both words', () => {
    render(bar());
    laidOut(55, 40);
    const label = screen.getByTestId('recite-middle', all).props.accessibilityLabel as string;
    expect(label).toContain('0:20');
    expect(label).toContain('يَسْجُدُونَ');
    expect(label).toContain('لِلشَّمْسِ');
  });

  /** The hidden measure's text, laid out this wide. */
  const measure = (width: number) =>
    fireEvent(screen.getByTestId('recite-measure', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 50 } } });
  const wordStyle = () => StyleSheet.flatten(screen.getByTestId('recite-words', all).props.style);

  // The widths CoreText gives at the bar's size (scripts, Nov 29 2026): half of the words are under 30 pt, 97% under 56, the
  // widest 83.
  // The time never moves with the words: they have all the room beside it, and it keeps its place by the score.
  it('[RECITE-35] while words come the time keeps its place, whatever they are', () => {
    const view = render(bar({ words: [] }));
    const middle = () => StyleSheet.flatten(screen.getByTestId('recite-middle', all).props.style).justifyContent;
    expect(middle()).toBe('flex-start');
    for (const words of [WORDS.slice(0, 1), WORDS, [{ w: 3, text: 'وَٱلْمُسْتَضْعَفِينَ', tone: 'wrong' as const }]]) {
      view.rerender(bar({ words }));
      expect(middle()).toBe('flex-start');
      expect(StyleSheet.flatten(screen.getByTestId('recite-words-place', all).props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    }
    view.rerender(bar({ words: WORDS, phase: 'checking' }));
    expect(middle()).toBe('flex-start');
    // A finished take's bar is as it was.
    view.rerender(bar({ words: WORDS, phase: 'done' }));
    expect(middle()).toBe('center');
  });

  const result = (text = '98.5% · 2 mistakes') => ({ text, onPress: jest.fn() });
  const done = (over: Partial<Props> = {}) => bar({ phase: 'done', result: result(), ...over });

  // After Stop, page hidden on an SE: the clock lay over the score ("98.5%0:44") and the result over ✕.
  it.each([
    // Pause is gone and ✕ is 6 pt narrower than Stop: 48 pt more than while reciting. The clock has no dot: 31.
    ['an SE, hidden', 104.5, 43.5, 126, false],
    ['an SE, shown', 180, 31, 126, true],
    ['a Pixel 6, hidden', 148, 31, 128, false],
    ['a Pro Max, hidden', 170, 31, 126, true],
    ['a Pro Max, hidden, at the largest text', 162, 37, 151, false],
    ['a Pro Max, hidden, a short result', 162, 37, 60, true],
  ])('a finished take’s result: the clock shows only where both fit (%s: %d pt, the clock %d, the result %d)', (_, middle, time, width, shown) => {
    render(done());
    laidOut(middle, time);
    measure(width);
    expect(clockShown()).toBe(shown);
    // Whatever is left, it is cut with "…", never drawn over the score.
    expect(StyleSheet.flatten(screen.getByTestId('recite-result').props.style)).toMatchObject({ flexShrink: 1 });
    expect(screen.getByTestId('recite-result').props.accessibilityLabel).toContain('2 mistakes');
  });

  it('the result keeps its clock while nothing is measured, and it opens the summary either way', () => {
    const r = result();
    render(done({ result: r }));
    expect(clockShown()).toBe(true);
    laidOut(104.5, 43.5);
    measure(125);
    fireEvent.press(screen.getByTestId('recite-result'));
    expect(r.onPress).toHaveBeenCalledTimes(1);
  });

  it('the store app, with no result in the bar, keeps its clock and the ✕', () => {
    render(done({ result: null }));
    laidOut(104.5, 43.5);
    expect(clockShown()).toBe(true);
    expect(screen.getByTestId('recite-close')).toBeTruthy();
  });

  it('Undo with no room for what it undoes is the button alone, its label whole and on one line', () => {
    const onUndo = jest.fn();
    render(bar({ undo: { text: 'Marked not a mistake', onUndo } }));
    // The clock is away, so it may never have been laid out.
    laidOut(56.5, 0);
    expect(screen.queryByTestId('recite-undo-text')).toBeNull();
    const undo = screen.getByText('Undo');
    expect(undo.props).toMatchObject({ numberOfLines: 1, maxFontSizeMultiplier: 1.2 });
    // "Undo" at 14 pt semibold and 2 pt a side fit a 360 pt phone's 41 pt, and an SE's 49 at the largest text.
    expect(StyleSheet.flatten(screen.getByTestId('recite-undo').props.style)).toMatchObject({ paddingHorizontal: 2 });
    expect((textWidth('Undo', 'title@17') * 14) / 17 + 4).toBeLessThanOrEqual(41);
    expect(screen.getByTestId('recite-undo').props.accessibilityLabel).toContain('Marked not a mistake');
    fireEvent.press(screen.getByTestId('recite-undo'));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('Undo where there is room is as it was', () => {
    render(bar({ hidden: false, undo: { text: 'Marked not a mistake', onUndo: jest.fn() } }));
    laidOut(132, 43.5);
    expect(screen.getByText('Removed')).toBeTruthy();
    expect(screen.getByText('Undo').props.maxFontSizeMultiplier).toBe(1.2);
  });

  it('Undo still has the clock’s place and the words’', () => {
    render(bar({ undo: { text: 'Marked not a mistake', onUndo: jest.fn() } }));
    laidOut(200, 40);
    expect(clockShown()).toBe(false);
    expect(screen.getByTestId('recite-undo')).toBeTruthy();
  });
});

describe('[RECITE-31] the line that explains', () => {
  const note = (over: Partial<NonNullable<Props['note']>> = {}) => ({ text: NOTE, colour: '#F0C05A', onPress: jest.fn(), ...over });

  it('is where and as it was: two lines at 13 pt with its dot, in the words’ place, the time beside it', () => {
    render(bar({ hidden: false, note: note() }));
    laidOut(131, 40);
    expect(screen.queryByTestId('recite-words')).toBeNull();
    expect(clockShown()).toBe(true);
    const line = screen.getByText(NOTE);
    expect(line.props.numberOfLines).toBe(2);
    expect(StyleSheet.flatten(line.props.style)).toMatchObject({ fontSize: 13, lineHeight: 16 });
  });

  it('a tap on it opens its sentence, and touches none of the bar’s buttons', () => {
    const n = note();
    const onPause = jest.fn();
    const onStop = jest.fn();
    const onScore = jest.fn();
    render(bar({ hidden: false, note: n, onPause, onStop, onScore }));
    fireEvent.press(screen.getByTestId('recite-note'));
    expect(n.onPress).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('recite-pause'));
    fireEvent.press(screen.getByTestId('recite-stop'));
    fireEvent.press(screen.getByTestId('recite-score-tap'));
    expect([onPause, onStop, onScore].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
    expect(n.onPress).toHaveBeenCalledTimes(1);
    // As tall as the bar, and no touch beyond its sides: Pause's and the score's reach 6 pt into the gaps.
    expect(StyleSheet.flatten(screen.getByTestId('recite-note').props.style)).toMatchObject({ alignSelf: 'stretch' });
    expect(screen.getByTestId('recite-note').props.hitSlop).toBeUndefined();
  });

  it('VoiceOver reaches the line as a button of its own and reads all of it', () => {
    render(bar({ note: note({ open: true }) }));
    expect(screen.getByTestId('recite-middle', all).props.accessible).toBe(false);
    const line = screen.getByTestId('recite-note');
    expect(line.props.accessibilityLabel).toBe(NOTE);
    expect(line.props.accessibilityRole).toBe('button');
    expect(line.props.accessibilityState).toMatchObject({ expanded: true });
  });

  it('page hidden on an SE, the time steps aside for it too, so there is a line to tap', () => {
    render(bar({ note: note() }));
    laidOut(55, 40);
    expect(clockShown()).toBe(false);
    expect(screen.getByText(NOTE)).toBeTruthy();
  });

  it.each([
    ['an SE', 56.5, 2],
    ['an SE at the largest text', 49, 1],
    ['a Pro', 84, 2],
  ])('where the clock stepped aside, no word of the line is broken in two: %s (%d pt, %i lines)', (_, middle, lines) => {
    render(bar({ note: note() }));
    laidOut(middle, 43.5);
    fireEvent(screen.getByTestId('recite-measure', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: textWidth('Amber:', 'meta@13', G), height: 16 } } });
    const line = screen.getByText(NOTE);
    expect(line.props.numberOfLines).toBe(lines);
    // One limit for every text; at its 1x size by its points (React Native's measurement cache).
    expect(line.props.maxFontSizeMultiplier).toBe(G);
    expect((StyleSheet.flatten(line.props.style).fontSize as number) * G).toBeCloseTo(13, 5);
  });

  it('where the clock stays, the line is drawn as it was', () => {
    render(bar({ hidden: false, note: note() }));
    laidOut(132, 43.5);
    expect(screen.queryByTestId('recite-measure', all)).toBeNull();
    expect(screen.getByText(NOTE).props).toMatchObject({ numberOfLines: 2, maxFontSizeMultiplier: 1.2 });
  });

  it('Undo has the line first, and a finished take has no line', () => {
    const view = render(bar({ note: note(), undo: { text: 'Marked not a mistake', onUndo: jest.fn() } }));
    expect(screen.queryByTestId('recite-note')).toBeNull();
    view.rerender(bar({ note: note(), phase: 'done' }));
    expect(screen.queryByTestId('recite-note')).toBeNull();
  });
});

// What the pictures of the Pro Max at the largest text showed (run 46328577744, Nov 29 2026): "Amb / er:…" and "Mar…",
// and on a 360 pt phone "U…" for Undo and "Pa…" for Paused. The bar's middle on each, as the pictures measure it.
describe('[RECITE-34] [RECITE-31] at the largest text', () => {
  const NARROW_360 = 34; // a 360 pt phone, a score, the page hidden
  const PRO_MAX = 114;
  const layout = (id: string, width: number) =>
    screen.getAllByTestId(id, all).forEach((m) => fireEvent(m, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 16 } } }));
  const note = (over: Partial<NonNullable<Props['note']>> = {}) => ({ text: NOTE, colour: '#F0C05A', onPress: jest.fn(), ...over });
  const meta = (text: string, scale = 1.2) => textWidth(text, 'meta@13', scale);
  const amber = (text: string) => Math.max(...text.split(' ').slice(0, 3).map((w) => meta(w)));

  it('the amber line: the time steps aside when its first words don’t fit beside it, so none is broken in two', () => {
    render(bar({ note: note() }));
    laidOut(PRO_MAX, 49);
    expect(clockShown()).toBe(true); // Nothing measured yet: as it was.
    layout('recite-measure-note', amber(NOTE));
    expect(noteFitsBeside(PRO_MAX, 49, amber(NOTE))).toBe(false);
    expect(clockShown()).toBe(false);
    // The line has the whole middle then, and "Amber:" fits it at 1× (a tight line, its dot and gap off it).
    expect(meta('Amber:', 1)).toBeLessThanOrEqual(PRO_MAX - 11);
  });

  it('at the default size on a Pro Max the time stays beside the amber line', () => {
    const need = Math.max(...NOTE.split(' ').slice(0, 3).map((w) => meta(w, 1)));
    expect(noteFitsBeside(122, 43, need)).toBe(true);
    render(bar({ note: note() }));
    laidOut(122, 43);
    layout('recite-measure-note', need);
    expect(clockShown()).toBe(true);
  });

  it('Undo: "Removed" beside it where it fits whole, else alone; VoiceOver says what it undoes either way', () => {
    const undo = (textWidth('Undo', 'title@17') * 14 * 1.2) / 17;
    const need = meta('Removed') + 8 + undo + 22;
    for (const [middle, whole] of [[need + 0.5, true], [need - 0.5, false], [PRO_MAX, false], [200, true]] as const) {
      expect(undoStandsAlone(middle, meta('Removed'), undo)).toBe(!whole);
      const view = render(bar({ undo: { text: 'Marked not a mistake', onUndo: jest.fn() } }));
      laidOut(middle, 0);
      layout('recite-measure-undo-word', meta('Removed'));
      layout('recite-measure-undo-label', undo);
      expect(screen.queryByTestId('recite-undo-text') != null).toBe(whole);
      if (whole) expect(screen.getByTestId('recite-undo-text').props).toMatchObject({ children: 'Removed', accessibilityLabel: 'Marked not a mistake' });
      expect(screen.getByTestId('recite-undo').props.accessibilityLabel).toBe('Marked not a mistake. Undo');
      view.unmount();
    }
  });

  it('no text is measured or drawn under two limits: React Native keeps one measurement for both', () => {
    const states: Partial<Props>[] = [{ undo: { text: 'Marked not a mistake', onUndo: jest.fn() } }, { paused: true }, { slow: true }, { note: note() }, { phase: 'done', result: { text: '98.5% · 2 mistakes', short: '2 mistakes', onPress: jest.fn() } }];
    for (const hidden of [true, false]) {
      for (const over of states) {
        for (const middle of [34, 49, 84, PRO_MAX, 200]) {
          const view = render(bar({ hidden, ...over }));
          laidOut(middle, 49);
          const texts = screen.UNSAFE_getAllByType(require('react-native').Text).filter((t) => typeof t.props.children === 'string' && /[a-z]/i.test(t.props.children));
          expect([...new Set(texts.map((t) => t.props.maxFontSizeMultiplier))]).toEqual([G]);
          view.unmount();
        }
      }
    }
  });

  it('a time a hair wider than its place still shows in a slow connection’s: a point over isn’t seen', () => {
    for (const [middle, shown] of [[48.5, true], [47, false]] as const) {
      const view = render(bar({ slow: true }));
      laidOut(middle, 49);
      layout('recite-measure-status-wide', 120);
      expect(clockShown()).toBe(shown);
      view.unmount();
    }
  });

  it('in Arabic it is the card’s own "Not a mistake", never the word for a mistake cleared from the page', () => {
    const { reciteLive: ar } = jest.requireActual('../../../i18n/ar/reciteLive');
    expect(ar.bar.removed).toBe(ar.card.notMistake);
    expect(JSON.stringify(ar)).toContain('أُزيل واحد');
    expect(ar.bar.removed).not.toContain('أُزيل');
  });

  it('a slow connection: "Slow connection", smaller down to 11 pt, then nothing, never cut; VoiceOver the whole sentence', () => {
    // 100 pt at 13 pt; at 11 pt 84.6: 100 and 90 hold it, 80 doesn't.
    for (const [middle, size] of [[100, 13], [90, 11.5], [80, null], [34, null]] as const) {
      const view = render(bar({ slow: true }));
      laidOut(middle, 43);
      layout('recite-measure-status-wide', 100 * G);
      const line = screen.queryByTestId('recite-status', all);
      if (size == null) expect(line).toBeNull();
      else {
        expect(line!.props.children).toBe('Slow connection');
        expect((StyleSheet.flatten(line!.props.style).fontSize as number) * G).toBeCloseTo(size, 5);
      }
      // Nothing of it drawn: the time has the place, unless it doesn't fit either.
      expect(clockShown()).toBe(size == null && middle >= 43);
      expect(screen.getByTestId('recite-middle', all).props.accessibilityLabel).toContain('Slow connection: checking is behind');
      view.unmount();
    }
  });

  it('a result the score’s pill says half of: its mistakes alone where it doesn’t fit whole, else as it was', () => {
    const result = { text: '98.5% · 2 mistakes', short: '2 mistakes', onPress: jest.fn() };
    const drawn = () => screen.getByTestId('recite-result');
    const show = (over: Partial<Props>, middle: number) => {
      const view = render(bar({ phase: 'done', result, ...over }));
      laidOut(middle, 31);
      layout('recite-measure', 126);
      if (screen.queryAllByTestId('recite-measure-result-short', all).length) layout('recite-measure-result-short', 70);
      return view;
    };
    let view = show({}, 170);
    expect(screen.getByText(/98\.5% · 2 mistakes/)).toBeTruthy();
    view.unmount();
    // An SE, the page hidden: 104.5 pt, where it was cut.
    view = show({}, 104.5);
    expect(screen.queryByText(/98\.5% · 2/)).toBeNull();
    expect(screen.getByText(/^2 mistakes/)).toBeTruthy();
    expect(drawn().props.accessibilityLabel).toContain('98.5% · 2 mistakes');
    // 70 + the time's 31 and the gap's 10 is more than 104.5.
    expect(clockShown()).toBe(false);
    view.unmount();
    // Not measured yet, the short one counts as the whole: the time is away, and back only if both fit.
    view = render(bar({ phase: 'done', result }));
    laidOut(120, 31);
    layout('recite-measure', 126);
    expect(clockShown()).toBe(false);
    layout('recite-measure-result-short', 70);
    expect(clockShown()).toBe(true);
    view.unmount();
    // No pill says the score: the result as it was.
    view = show({ score: null }, 104.5);
    expect(screen.getByText(/98\.5% · 2 mistakes/)).toBeTruthy();
    view.unmount();
  });

  it('Undo alone, where its label doesn’t fit either, is smaller, never cut: a 360 pt phone at the largest text', () => {
    render(bar({ undo: { text: 'Marked not a mistake', onUndo: jest.fn() } }));
    laidOut(NARROW_360, 0);
    const wide = (textWidth('Undo', 'title@17') * 14) / 17;
    layout('recite-measure-undo-label', wide * G);
    const size = (StyleSheet.flatten(screen.getByText('Undo').props.style).fontSize as number) * G;
    expect(size).toBeLessThan(14);
    expect((wide * size) / 14 + 4).toBeLessThanOrEqual(NARROW_360 + 0.01);
    // On a phone where it fits it is as it was.
    expect(fitSize(60, wide, 14, 9)).toBe(14);
  });

  it('Paused, where the time stepped aside, is smaller rather than cut: a 360 pt phone at the largest text', () => {
    render(bar({ paused: true }));
    laidOut(NARROW_360, 43.5);
    expect(clockShown()).toBe(false);
    const wide = meta('Paused', 1);
    layout('recite-measure-status-wide', wide * G);
    const size = (StyleSheet.flatten(screen.getByTestId('recite-status', all).props.style).fontSize as number) * G;
    expect(size).toBeLessThan(13);
    expect((wide * size) / 13).toBeLessThanOrEqual(NARROW_360 + 0.01);
  });

  it('the status beside the time: the time steps aside where they don’t both fit (Arabic “Paused” on a Pro Max at the largest text)', () => {
    render(bar({ paused: true }));
    laidOut(PRO_MAX, 49);
    expect(clockShown()).toBe(true);
    // "متوقف مؤقتًا" is 77 pt at 1.2× (run 46334189760); the clock leaves 55.
    layout('recite-measure-status-wide', 77);
    expect(clockShown()).toBe(false);
  });

  it('where both fit the status and the time stay together, as in English on a Pro Max at the largest text', () => {
    render(bar({ paused: true }));
    laidOut(PRO_MAX, 49);
    layout('recite-measure-status-wide', meta('Paused'));
    expect(clockShown()).toBe(true);
  });

  it('a label never goes under its least size, and one that fits keeps its own', () => {
    expect(fitSize(100, 40, 14, 9)).toBe(14);
    expect(fitSize(5, 40, 14, 9)).toBe(9);
    expect(fitSize(0, 40, 14, 9)).toBe(14); // Not laid out yet.
  });
});

// The lines read whole (RECITE-49): on an iPhone Pro with the page hidden "You continued with Luqman 31:6" showed "You /
// continued…", and on an SE "1 mistake on page 245" showed "1 / mistak…": the score took the room the line needed. Jest
// draws at the largest text (G): the SE's middle there is 49 pt, its clock 49 and its score's place 78 (Nov 29 2026's
// captures, "98.5%" in its pill); a 360 pt phone's middle 34.
describe('[RECITE-49] a line read whole', () => {
  const meta = (text: string, scale = G) => textWidth(text, 'meta@13', scale);
  const INTO = 'Luqman 31:6, a similar ayah';
  const whole = (text = INTO) => ({ text, colour: '#E5484D', onPress: jest.fn(), whole: true });
  const scoreShown = () => (StyleSheet.flatten(screen.getByTestId('recite-score-place', all).props.style) ?? {}).display !== 'none';
  /** Each of the line's words as the phone draws it. */
  const measureWords = () =>
    screen.getAllByTestId('recite-measure-note', all).forEach((m) =>
      fireEvent(m, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: meta(String(m.props.children)), height: 16 } } }),
    );
  const layoutScore = (width: number) => fireEvent(screen.getByTestId('recite-score-place', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 30 } } });

  it('lines: as full as they go, broken only between words', () => {
    expect(linesFor([40, 40, 40], 100, 4)).toBe(2);
    expect(linesFor([40, 40, 40], 130, 4)).toBe(1);
    expect(linesFor([40, 101], 100, 4)).toBe(Infinity);
    expect(linesFor([10], 0, 4)).toBe(Infinity);
  });

  it('beside the time where it fits, then in its place, then in the score’s too; unmeasured, beside', () => {
    const words = INTO.split(' ').map((w) => meta(w));
    expect(wholeLinePlace(words, 49, 49, 84, G)).toBe('score'); // an SE, the page hidden
    expect(wholeLinePlace(words, 192, 49, 84, G)).toBe('beside'); // a Pro Max, the page shown
    expect(wholeLinePlace(words, 49, 49, 0, G)).toBe('aside'); // no score to step aside: the time's place, as before
    expect(wholeLinePlace([...words.slice(1), undefined], 49, 49, 84, G)).toBe('beside');
  });

  it.each([
    ['where the reciter went', INTO],
    ['a mistake on another page', '1 mistake on page 245'],
    ['the place being looked for', 'Finding your place…'],
  ])('an SE, the page hidden: %s has the score’s place too, every word of it whole in its two lines', (_, text) => {
    const view = render(bar({ note: whole(text), onScore: jest.fn() }));
    laidOut(49, 49);
    layoutScore(78);
    expect(scoreShown()).toBe(true); // Nothing measured yet: as it was.
    measureWords();
    expect(scoreShown()).toBe(false);
    expect(clockShown()).toBe(false);
    // The middle grows by the score's place; laid out again, it stays so (nothing goes back and forth).
    laidOut(49 + 78 + 6, 49);
    expect(scoreShown()).toBe(false);
    const line = screen.getByText(text);
    expect(line.props.numberOfLines).toBe(2);
    expect(linesFor(text.split(' ').map((w) => meta(w, 1)), 49 + 84 - 11, 4)).toBeLessThanOrEqual(2);
    // The line gone, the score is back where it was.
    view.rerender(bar({ note: null, onScore: jest.fn() }));
    expect(scoreShown()).toBe(true);
  });

  it('a Pro Max, the page shown: the line beside the time, the score and time where they are', () => {
    render(bar({ hidden: false, note: whole() }));
    laidOut(192, 49);
    layoutScore(78);
    measureWords();
    expect(scoreShown()).toBe(true);
    expect(clockShown()).toBe(true);
  });

  it('a 360 pt phone at the largest text: the place first, whole on the line’s first row, and the rest in two', () => {
    const words = INTO.split(' ');
    expect(wholeLinePlace(words.map((w) => meta(w)), 34, 49, 84, G)).toBe('score');
    const room = 34 + 84 - 11;
    expect(meta('Luqman', 1) + 4 + meta('31:6,', 1)).toBeLessThanOrEqual(room);
    expect(linesFor(words.map((w) => meta(w, 1)), room, 4)).toBe(2);
  });

  it('the amber line is as it was: its start in the bar, its sentence a tap away; the score never steps aside for it', () => {
    render(bar({ note: { text: NOTE, colour: '#F0C05A', onPress: jest.fn() }, onScore: jest.fn() }));
    laidOut(49, 49);
    layoutScore(78);
    screen.getAllByTestId('recite-measure-note', all).forEach((m) =>
      fireEvent(m, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: meta(String(m.props.children)), height: 16 } } }),
    );
    expect(screen.getAllByTestId('recite-measure-note', all)).toHaveLength(3);
    expect(scoreShown()).toBe(true);
  });
});

describe('[RECITE-46] a line that only says something', () => {
  it('VoiceOver reads its whole sentence where the bar draws a shorter one', () => {
    render(bar({ note: { text: 'Finding your place: turn to your page', label: 'Finding your place. Turn to the page you’re reciting, and it looks for you there.', colour: '#888', whole: true } }));
    expect(String(screen.getByTestId('recite-middle', all).props.accessibilityLabel)).toBe('0:20, recording. Finding your place. Turn to the page you’re reciting, and it looks for you there.');
  });
});

// Takes by their mistakes (RECITE-47): "2 mistakes" and "No mistakes" are 27 and 37 pt wider than "98.5%" in their pill,
// and an SE with the page hidden had 19 pt left for the words (at the largest text, 3). Jest draws at the largest text:
// the SE's middle with "98.5%" (78 pt with its gap) is 49 there, a Pro Max's 114.
describe('[RECITE-47] the count alone where the whole pill leaves no room for a word', () => {
  const pill = (text: string) => (textWidth(text, 'figure@16', G) * 14) / 16;
  const PERCENT = 78;
  const placeOf = (text: string) => pill(text) + 22;
  const pillText = () => String(screen.getByTestId('recite-score', all).findByType(require('../../v2/Text').Text).props.children);
  const measurePills = () =>
    screen.getAllByTestId('recite-measure-pill', all).forEach((m) =>
      fireEvent(m, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: pill(String(m.props.children)), height: 18 } } }),
    );
  const score = (n: number) => ({
    text: n === 0 ? 'No mistakes' : n === 1 ? '1 mistake' : `${n} mistakes`,
    level: n === 0 ? ('good' as const) : ('ink' as const),
    spoken: `${n === 0 ? 'No mistakes' : `${n} mistakes`}. Show your mistakes`,
    short: String(n),
  });

  it.each([
    ['2 mistakes', 2, '2'],
    ['No mistakes', 0, '0'],
  ])('an SE, the page hidden: "%s" is its count alone, and stays so laid out again', (whole, n, alone) => {
    render(bar({ score: score(n), onScore: jest.fn() }));
    const middle = 49 - (placeOf(whole) - PERCENT + 6) + 6;
    laidOut(middle, 49);
    fireEvent(screen.getByTestId('recite-score-place', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: placeOf(whole), height: 30 } } });
    expect(pillText()).toBe(whole); // Nothing measured yet: as it was.
    measurePills();
    expect(middle - 0).toBeLessThan(WORD_ROOM);
    expect(pillText()).toBe(alone);
    // Laid out again with the count alone: the words have room, and nothing goes back and forth.
    laidOut(middle + placeOf(whole) - placeOf(alone), 49);
    expect(middle + placeOf(whole) - placeOf(alone)).toBeGreaterThanOrEqual(WORD_ROOM);
    expect(pillText()).toBe(alone);
    // VoiceOver says it in full either way.
    expect(screen.getByTestId('recite-score-tap', all).props.accessibilityLabel).toBe(score(n).spoken);
  });

  it('a Pro Max, the page hidden, during a take: the count alone, so the time stays beside a word (Majd, Dec 11 2026)', () => {
    // His screenshot: "11 mistakes" whole and no time ("I can't actually see the time that's being elapsed").
    render(bar({ score: score(2), onScore: jest.fn() }));
    laidOut(114 - (placeOf('2 mistakes') - PERCENT), 49);
    fireEvent(screen.getByTestId('recite-score-place', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: placeOf('2 mistakes'), height: 30 } } });
    measurePills();
    expect(pillText()).toBe('2');
    expect(clockShown()).toBe(true);
  });

  it('a Pro Max, the page hidden, once the take is done: "2 mistakes" whole, as it was', () => {
    render(bar({ phase: 'done', score: score(2), onScore: jest.fn() }));
    laidOut(114 - (placeOf('2 mistakes') - PERCENT), 49);
    fireEvent(screen.getByTestId('recite-score-place', all), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: placeOf('2 mistakes'), height: 30 } } });
    measurePills();
    expect(pillText()).toBe('2 mistakes');
  });

  it('the percentage is never cut down: it has no count alone', () => {
    render(bar({ score: { text: '98.5%', level: 'warn' } }));
    laidOut(20, 49);
    expect(screen.queryByTestId('recite-measure-pill', all)).toBeNull();
    expect(pillText()).toBe('98.5%');
  });
});
