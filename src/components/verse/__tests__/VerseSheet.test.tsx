import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { ThemeProvider } from '../../../context/ThemeContext';

// Web links open through lib/openWebPage (the in-app browser first, LINK-1).
const mockOpenWebPage = jest.fn(async (_url: string) => 'in-app');
jest.mock('../../../lib/openWebPage', () => ({ openWebPage: (url: string) => mockOpenWebPage(url) }));
jest.mock('firebase/auth', () => ({ getAuth: () => ({ currentUser: null }) }));
// Shared values that last across renders, as on a device (the stock mock makes a
// new one every render, and the sheet re-renders as its verse loads).
jest.mock('react-native-reanimated', () => {
  const mock = require('react-native-reanimated/mock');
  const { useRef } = require('react');
  return {
    ...mock,
    useSharedValue: (init: unknown) => {
      const ref = useRef(null);
      if (!ref.current) ref.current = mock.useSharedValue(init);
      return ref.current;
    },
  };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// 2:282, the longest verse: far taller than any sheet.
const mockLongArabic = 'يَـٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوٓا۟ إِذَا تَدَايَنتُم بِدَيْنٍ إِلَىٰٓ أَجَلٍۢ مُّسَمًّۭى فَٱكْتُبُوهُ '.repeat(12);
const mockLongTranslation =
  'O you who have believed, when you contract a debt for a specified term, write it down. '.repeat(20) + 'THE LAST WORDS';
jest.mock('../../../lib/translation', () => {
  const actual = jest.requireActual('../../../lib/translation');
  return {
    ...actual,
    getVerseText: jest.fn((sura: number, ayah: number) =>
      Promise.resolve({
        sura,
        ayah,
        arabic: mockLongArabic,
        translation: mockLongTranslation,
        translationName: 'Saheeh International',
      }),
    ),
    // Nothing is in memory unless a test says so; fetching ahead is only recorded.
    peekVerseText: jest.fn(() => null),
    // The Arabic by itself: the app's own words, on the phone (WORD-5).
    getArabicVerse: jest.fn((sura: number, ayah: number) => Promise.resolve(`arabic ${sura}:${ayah}`)),
    prefetchVerseNeighbours: jest.fn(),
  };
});

const mockHasSaheehSura = jest.fn((_sura: number) => true);
jest.mock('../../../lib/saheeh', () => ({
  ...jest.requireActual('../../../lib/saheeh'),
  hasSaheehSura: (sura: number) => mockHasSaheehSura(sura),
}));

import { Dimensions } from 'react-native';
import { __resetNetworkStateForTests, setNetworkState } from '../../../lib/networkState';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { touchHandlingAncestor } from '../../../../jest/scrollable';
import { sheetMaxHeight, VerseSheet, verseSheetRelease, visibleLoadState } from '../VerseSheet';
import { DISMISS_DISTANCE, DISMISS_VELOCITY } from '../../v2/Sheet';

// The safe-area mock has no insets (react-native-safe-area-context/jest/mock).
const TOP = 0;
const SCREEN = Dimensions.get('window').height;
const HEIGHT = { normal: sheetMaxHeight(SCREEN, TOP, false), expanded: sheetMaxHeight(SCREEN, TOP, true) };

const props = (verse: { page: number; sura: number; ayah: number } | null) => ({
  verse,
  translationId: undefined,
  onChangeTranslation: jest.fn(),
  reciter: undefined,
  onChangeReciter: jest.fn(),
  onNavigate: jest.fn(),
  onClose: jest.fn(),
});
const wrap = (ui: React.ReactElement) => <ThemeProvider>{ui}</ThemeProvider>;
const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

// The first render (theme, fonts, the mocked load) can take seconds on CI.
jest.setTimeout(30_000);

describe('VerseSheet with a long verse', () => {
  it('scrolls the verse under a header that stays put (it used to be cut off)', async () => {
    render(wrap(<VerseSheet {...props({ page: 48, sura: 2, ayah: 282 })} />));
    expect(await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 })).toBeTruthy();
    // Bounded by the sheet, so it can scroll: without flexShrink it grew past it.
    expect(style('verse-scroll')).toMatchObject({ flexShrink: 1 });
    // And a drag reaches it: nothing above it handles touches. The backdrop used
    // to wrap the sheet, and on iOS that kept the verse from scrolling at all.
    expect(touchHandlingAncestor(screen.getByTestId('verse-scroll'))).toBeNull();
    // The header is outside the scrolling part.
    const scroll = screen.getByTestId('verse-scroll');
    const inside = (label: string) => {
      let node = screen.getByLabelText(label).parent;
      while (node) {
        if (node === scroll) return true;
        node = node.parent;
      }
      return false;
    };
    expect(inside('Close')).toBe(false);
    expect(inside('Next verse')).toBe(false);
    expect(inside('More')).toBe(false);
  });

  it('expands to nearly the whole screen from the grabber, and back', async () => {
    render(wrap(<VerseSheet {...props({ page: 48, sura: 2, ayah: 282 })} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    expect(style('verse-sheet')).toMatchObject({ maxHeight: HEIGHT.normal });
    fireEvent.press(screen.getByLabelText('Expand the translation'));
    expect(style('verse-sheet')).toMatchObject({ maxHeight: HEIGHT.expanded });
    fireEvent.press(screen.getByLabelText('Make the translation smaller'));
    expect(style('verse-sheet')).toMatchObject({ maxHeight: HEIGHT.normal });
  });

  it('starts the next verse at its top (its text replaces the scrolled one)', async () => {
    const { rerender } = render(wrap(<VerseSheet {...props({ page: 48, sura: 2, ayah: 282 })} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    const before = screen.getByTestId('verse-scroll');
    await act(async () => {
      rerender(wrap(<VerseSheet {...props({ page: 49, sura: 2, ayah: 283 })} />));
    });
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    // A new scrolling view (scrolled to the top), not the old one kept scrolled down.
    expect(screen.getByTestId('verse-scroll')).not.toBe(before);
  });

  it('opens the … menu under the header, wherever large text puts it', async () => {
    render(wrap(<VerseSheet {...props({ page: 48, sura: 2, ayah: 282 })} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    const header = screen.getByLabelText('Expand the translation').parent!.parent!;
    fireEvent(header, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 140 } } });
    fireEvent.press(screen.getByLabelText('More'));
    const menu = screen.getByText('Select translation');
    let node: any = menu;
    let top: number | undefined;
    while (node && top === undefined) {
      top = StyleSheet.flatten(node.props?.style)?.top;
      node = node.parent;
    }
    expect(top).toBe(140);
  });

  it('reopens at normal height after being closed expanded', async () => {
    const { rerender } = render(wrap(<VerseSheet {...props({ page: 48, sura: 2, ayah: 282 })} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    fireEvent.press(screen.getByLabelText('Expand the translation'));
    await act(async () => rerender(wrap(<VerseSheet {...props(null)} />)));
    await act(async () => rerender(wrap(<VerseSheet {...props({ page: 1, sura: 1, ayah: 1 })} />)));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    expect(style('verse-sheet')).toMatchObject({ maxHeight: HEIGHT.normal });
  });
});

describe('the sheet', () => {
  it('a tap on the dimmed backdrop closes it', async () => {
    const p = props({ page: 48, sura: 2, ayah: 282 });
    render(wrap(<VerseSheet {...p} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    fireEvent.press(screen.getByLabelText('Close translation'));
    expect(p.onClose).toHaveBeenCalled();
  });

  /** A drag the way Gesture Handler reports it: the header's or the verse's. */
  async function drag(id: 'verse-sheet-drag' | 'verse-sheet-body-drag', translationY: number, velocityY = 0) {
    act(() => {
      fireGestureHandler(getByGestureTestId(id), [
        { state: State.BEGAN, translationY: 0 },
        { state: State.ACTIVE, translationY: Math.sign(translationY) * 12 },
        { state: State.ACTIVE, translationY },
        { state: State.END, translationY, velocityY },
      ]);
    });
    // runOnJS hands the result back to the JS thread a moment later.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
  const open = async () => {
    const p = props({ page: 48, sura: 2, ayah: 282 });
    render(wrap(<VerseSheet {...p} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    return p;
  };

  it('dragging the grabber or the header down past the threshold closes it, as every sheet', async () => {
    const p = await open();
    await drag('verse-sheet-drag', DISMISS_DISTANCE + 40);
    expect(p.onClose).toHaveBeenCalledTimes(1);
  });

  it('a short drag springs back; a short fling down closes it', async () => {
    const p = await open();
    await drag('verse-sheet-drag', 50, 200);
    expect(p.onClose).not.toHaveBeenCalled();
    await drag('verse-sheet-drag', 40, DISMISS_VELOCITY + 400);
    expect(p.onClose).toHaveBeenCalledTimes(1);
  });

  it('dragging up expands it; expanded, a drag down brings it back to normal height, a long one closes it', async () => {
    const p = await open();
    await drag('verse-sheet-drag', -80);
    expect(style('verse-sheet')).toMatchObject({ maxHeight: HEIGHT.expanded });
    await drag('verse-sheet-drag', DISMISS_DISTANCE + 20);
    expect(style('verse-sheet')).toMatchObject({ maxHeight: HEIGHT.normal });
    expect(p.onClose).not.toHaveBeenCalled();
    await drag('verse-sheet-drag', -80);
    await drag('verse-sheet-drag', 2000);
    expect(p.onClose).toHaveBeenCalledTimes(1);
  });

  it('the verse drags the sheet down only from its top: scrolled into it, the drag scrolls it back first', async () => {
    const p = await open();
    const verse = screen.getByTestId('verse-scroll');
    fireEvent.scroll(verse, { nativeEvent: { contentOffset: { x: 0, y: 300 } } });
    await drag('verse-sheet-body-drag', DISMISS_DISTANCE + 60);
    expect(p.onClose).not.toHaveBeenCalled();
    fireEvent.scroll(verse, { nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    await drag('verse-sheet-body-drag', DISMISS_DISTANCE + 60);
    expect(p.onClose).toHaveBeenCalledTimes(1);
    // The verse doesn't bounce at its top: the drag moves the sheet instead.
    expect(verse.props.bounces).toBe(false);
  });

  describe('[TRANS-9] another ayah starts at its top', () => {
    const { getVerseText, peekVerseText } = jest.requireMock('../../../lib/translation') as Record<string, jest.Mock>;
    afterEach(() => peekVerseText.mockReset().mockReturnValue(null));
    const known = (sura: number, ayah: number) => ({ sura, ayah, arabic: `a${ayah}`, translation: `t${ayah}`, translationName: 'Saheeh International' });

    it.each([
      ['already in memory', () => peekVerseText.mockImplementation(known)],
      ['loaded', () => getVerseText.mockImplementation((s: number, a: number) => Promise.resolve(known(s, a)))],
    ])('%s: the last one, scrolled, leaves nothing of its scroll, and a drag down closes it', async (_how, make) => {
      const before = getVerseText.getMockImplementation();
      make();
      const p = props({ page: 3, sura: 2, ayah: 6 });
      render(wrap(<VerseSheet {...p} />));
      await screen.findByText('t6', {}, { timeout: 10_000 });
      const last = screen.getByTestId('verse-scroll');
      fireEvent.scroll(last, { nativeEvent: { contentOffset: { x: 0, y: 300 } } });
      screen.rerender(wrap(<VerseSheet {...p} verse={{ page: 3, sura: 2, ayah: 7 }} />));
      await screen.findByText('t7', {}, { timeout: 10_000 });
      // A scroll view of its own: the phone keeps a kept one's offset.
      expect(screen.getByTestId('verse-scroll')).not.toBe(last);
      await drag('verse-sheet-body-drag', DISMISS_DISTANCE + 60);
      expect(p.onClose).toHaveBeenCalledTimes(1);
      getVerseText.mockImplementation(before as never);
    });

    it('the same ayah in another translation stays where it was scrolled', async () => {
      peekVerseText.mockImplementation(known);
      const p = props({ page: 3, sura: 2, ayah: 6 });
      render(wrap(<VerseSheet {...p} />));
      await screen.findByText('t6', {}, { timeout: 10_000 });
      const last = screen.getByTestId('verse-scroll');
      fireEvent.scroll(last, { nativeEvent: { contentOffset: { x: 0, y: 300 } } });
      screen.rerender(wrap(<VerseSheet {...p} translationId="en.khattab" />));
      expect(screen.getByTestId('verse-scroll')).toBe(last);
      await drag('verse-sheet-body-drag', DISMISS_DISTANCE + 60);
      expect(p.onClose).not.toHaveBeenCalled();
    });
  });

  it('VoiceOver: the grabber has a Close action, and the escape gesture closes it', async () => {
    const p = await open();
    const handle = screen.getByTestId('verse-sheet-handle');
    expect(handle.props.accessibilityActions).toEqual(expect.arrayContaining([{ name: 'close', label: 'Close' }]));
    fireEvent(handle, 'accessibilityAction', { nativeEvent: { actionName: 'close' } });
    expect(p.onClose).toHaveBeenCalledTimes(1);
    fireEvent(screen.getByTestId('verse-sheet'), 'accessibilityEscape');
    expect(p.onClose).toHaveBeenCalledTimes(2);
  });

  it('is at most 70% of the screen, or everything below the status bar expanded', () => {
    expect(sheetMaxHeight(667, 20, false)).toBe(467);
    expect(sheetMaxHeight(667, 20, true)).toBe(639);
    expect(sheetMaxHeight(956, 62, true)).toBe(886);
  });
});

describe('verseSheetRelease', () => {
  it('normal height: closes like every sheet (past 120pt or 30% of it, or flung); up expands', () => {
    expect(verseSheetRelease(130, 0, 600, false)).toBe('close');
    expect(verseSheetRelease(100, 0, 600, false)).toBe('back');
    expect(verseSheetRelease(30, DISMISS_VELOCITY + 100, 600, false)).toBe('close');
    expect(verseSheetRelease(-60, 0, 600, false)).toBe('expand');
    expect(verseSheetRelease(10, 0, 600, false)).toBe('back');
  });

  it('expanded: a drag past the threshold shrinks it, half the sheet (or a quarter flung) closes it', () => {
    expect(verseSheetRelease(130, 0, 800, true)).toBe('shrink');
    expect(verseSheetRelease(420, 0, 800, true)).toBe('close');
    expect(verseSheetRelease(220, DISMISS_VELOCITY + 100, 800, true)).toBe('close');
    expect(verseSheetRelease(60, 0, 800, true)).toBe('back');
    expect(verseSheetRelease(-60, 0, 800, true)).toBe('back');
  });
});

describe('VerseSheet: The Clear Quran', () => {
  const { getVerseText } = jest.requireMock('../../../lib/translation');
  const { ClearQuranError } = jest.requireActual('../../../lib/clearQuran');
  const tcqVerse = (translation: string) => (sura: number, ayah: number) =>
    Promise.resolve({ sura, ayah, arabic: mockLongArabic, translation, translationName: 'The Clear Quran®' });

  it('shows its text exactly as given, with one credit line pinned under the verse, linking to its site', async () => {
    getVerseText.mockImplementationOnce(
      tcqVerse('Indeed, those who persist in disbelief—it is the same whether you warn them or not—they will never believe.<footnote id="9" number="1"></footnote>'),
    );
    const open = mockOpenWebPage;
    open.mockClear();
    render(wrap(<VerseSheet {...props({ page: 3, sura: 2, ayah: 6 })} translationId="en.khattab" />));
    await screen.findByTestId('verse-translation', {}, { timeout: 10_000 });
    // The words untouched; the footnote marker as its raised number.
    expect(screen.getByText(/Indeed, those who persist in disbelief—it is the same whether you warn them or not—they will never believe\./)).toBeTruthy();
    expect(screen.getByText('¹')).toBeTruthy();
    expect(screen.queryByText(/<footnote/)).toBeNull();
    const credit = screen.getByTestId('translation-credit');
    expect(screen.getByText('The Clear Quran® by Dr. Mustafa Khattab')).toBeTruthy();
    // Outside the scrolling part, so it is always in view.
    let node = credit.parent;
    while (node) {
      expect(node).not.toBe(screen.getByTestId('verse-scroll'));
      node = node.parent;
    }
    fireEvent.press(screen.getByText('theclearquran.org'));
    expect(open).toHaveBeenCalledWith('https://theclearquran.org');
  });

  it("when its text can't be loaded: \"Couldn't load translation\" and a retry, never another translation", async () => {
    getVerseText
      .mockImplementationOnce(() => Promise.reject(new ClearQuranError('RATE_LIMITED', 'busy')))
      .mockImplementationOnce(tcqVerse('In the Name of Allah—the Most Compassionate, Most Merciful.'));
    render(wrap(<VerseSheet {...props({ page: 1, sura: 1, ayah: 1 })} translationId="en.khattab" />));
    expect(await screen.findByText("Couldn't load translation", {}, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getByText(/Try again in a minute/)).toBeTruthy();
    expect(screen.queryByText('Saheeh International')).toBeNull();
    expect(screen.queryByTestId('verse-translation')).toBeNull();
    fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('In the Name of Allah—the Most Compassionate, Most Merciful.', {}, { timeout: 10_000 })).toBeTruthy();
  });

  it('a result is shown only for the translation and verse it was loaded for', () => {
    const text = { sura: 2, ayah: 6, arabic: 'x', translation: 'Saheeh text', translationName: 'Saheeh International' };
    const saheeh = { status: 'ready' as const, text, for: 'en.sahih|2:6' };
    // The first render after choosing The Clear Quran (before its load starts):
    // Saheeh's text must not appear above The Clear Quran's credit.
    expect(visibleLoadState(saheeh, 'en.khattab|2:6')).toEqual({ status: 'loading' });
    expect(visibleLoadState(saheeh, 'en.sahih|2:7')).toEqual({ status: 'loading' });
    expect(visibleLoadState(saheeh, 'en.sahih|2:6')).toBe(saheeh);
    const failed = { status: 'error' as const, error: new Error('x'), for: 'en.sahih|2:6' };
    expect(visibleLoadState(failed, 'en.khattab|2:6')).toEqual({ status: 'loading' });
  });

  it('switching to it never shows its credit under the previous translation’s text', async () => {
    let resolveTcq: (v: unknown) => void = () => undefined;
    const p = props({ page: 48, sura: 2, ayah: 282 });
    const { rerender } = render(wrap(<VerseSheet {...p} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    getVerseText.mockImplementationOnce(() => new Promise((r) => (resolveTcq = r)));
    rerender(wrap(<VerseSheet {...p} translationId="en.khattab" />));
    // Saheeh's text is gone the moment the choice changes; no credit until its own text is in.
    expect(screen.queryByText(/THE LAST WORDS/)).toBeNull();
    expect(screen.queryByTestId('translation-credit')).toBeNull();
    await act(async () =>
      resolveTcq({ sura: 2, ayah: 282, arabic: 'x', translation: 'O believers!', translationName: 'The Clear Quran®' }),
    );
    expect(screen.getByText('O believers!')).toBeTruthy();
    expect(screen.getByTestId('translation-credit')).toBeTruthy();
    // And back: the credit goes with its text, and Saheeh's comes with its own.
    rerender(wrap(<VerseSheet {...p} translationId="en.sahih" />));
    expect(screen.queryByText('O believers!')).toBeNull();
    expect(screen.queryByTestId('translation-credit')).toBeNull();
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    expect(screen.queryByText('The Clear Quran® by Dr. Mustafa Khattab')).toBeNull();
    expect(screen.getByText('Saheeh International, issued by Noor International Center')).toBeTruthy();
  });

  it('Saheeh International: its text with raised markers, its footnotes as given, and the credit QuranEnc asks for', async () => {
    getVerseText.mockImplementationOnce((sura: number, ayah: number) =>
      Promise.resolve({
        sura,
        ayah,
        arabic: 'بِسۡمِ',
        translation: 'In the name of Allāh,[2] the Entirely Merciful, the Especially Merciful.[3]',
        translationName: 'Saheeh International',
        footnotes: '[2] Allāh is a proper name.\n[3] Ar-Raḥmān and ar-Raḥeem are two names of Allāh.',
        version: '1.1.2',
      }),
    );
    const open = mockOpenWebPage;
    open.mockClear();
    render(wrap(<VerseSheet {...props({ page: 1, sura: 1, ayah: 1 })} />));
    await screen.findByTestId('verse-translation', {}, { timeout: 10_000 });
    expect(screen.queryByText(/\[2\]/)).toBeNull();
    expect(screen.getByText(/In the name of Allāh,/)).toBeTruthy();
    expect(screen.getAllByText('²').length).toBeGreaterThan(0);
    expect(screen.getByText(/Allāh is a proper name\./)).toBeTruthy();
    expect(screen.getByText(/Ar-Raḥmān and ar-Raḥeem are two names of Allāh\./)).toBeTruthy();
    // The publisher, the version and QuranEnc.com, pinned under the verse.
    expect(screen.getByText('Saheeh International, issued by Noor International Center · v1.1.2')).toBeTruthy();
    fireEvent.press(screen.getByText('QuranEnc.com'));
    expect(open).toHaveBeenCalledWith('https://quranenc.com/en/browse/english_saheeh');
    // The Arabic's source, with Tanzil's link.
    expect(screen.getByText('Arabic text: Tanzil Project · ')).toBeTruthy();
    fireEvent.press(screen.getByText('tanzil.net'));
    expect(open).toHaveBeenCalledWith('https://tanzil.net');
  });

  describe('offline', () => {
    beforeEach(() => {
      setNetworkState({ connected: false, type: 'none' });
      mockHasSaheehSura.mockReset().mockReturnValue(true);
    });
    afterEach(() => __resetNetworkStateForTests());

    it('a verse not read before: it needs the internet; Saheeh International is offline, one tap away', async () => {
      getVerseText.mockImplementationOnce(() => Promise.reject(new ClearQuranError('NETWORK', 'offline')));
      const p = props({ page: 50, sura: 2, ayah: 280 });
      render(wrap(<VerseSheet {...p} translationId="en.khattab" />));
      expect(await screen.findByText('The Clear Quran® needs the internet', {}, { timeout: 10_000 })).toBeTruthy();
      expect(screen.getByText('Saheeh International is available offline.')).toBeTruthy();
      expect(mockHasSaheehSura).toHaveBeenCalledWith(2);
      fireEvent.press(screen.getByText('Show Saheeh International'));
      expect(p.onChangeTranslation).toHaveBeenCalledWith('en.sahih');
      expect(screen.getByText('Try again')).toBeTruthy();
    });

    it('Saheeh International not on the phone either: no promise it can’t keep', async () => {
      mockHasSaheehSura.mockReturnValue(false);
      getVerseText.mockImplementationOnce(() => Promise.reject(new ClearQuranError('NETWORK', 'offline')));
      render(wrap(<VerseSheet {...props({ page: 50, sura: 2, ayah: 280 })} translationId="en.khattab" />));
      expect(await screen.findByText('The Clear Quran® needs the internet', {}, { timeout: 10_000 })).toBeTruthy();
      expect(screen.queryByText('Saheeh International is available offline.')).toBeNull();
      expect(screen.getByText(/Try again once you're online/)).toBeTruthy();
      expect(screen.queryByText('Show Saheeh International')).toBeNull();
    });

    it('loads again by itself when the connection comes back', async () => {
      getVerseText
        .mockImplementationOnce(() => Promise.reject(new ClearQuranError('NETWORK', 'offline')))
        .mockImplementationOnce(tcqVerse('O believers!'));
      render(wrap(<VerseSheet {...props({ page: 50, sura: 2, ayah: 280 })} translationId="en.khattab" />));
      expect(await screen.findByText('The Clear Quran® needs the internet', {}, { timeout: 10_000 })).toBeTruthy();
      await act(async () => setNetworkState({ connected: true, type: 'wifi' }));
      expect(await screen.findByText('O believers!', {}, { timeout: 10_000 })).toBeTruthy();
    });

    it('Saheeh International not downloaded yet: says so', async () => {
      getVerseText.mockImplementationOnce(() => Promise.reject(new Error('Network request failed')));
      render(wrap(<VerseSheet {...props({ page: 50, sura: 2, ayah: 280 })} />));
      expect(
        await screen.findByText("This verse's translation isn't downloaded yet. It shows when you're back online.", {}, { timeout: 10_000 }),
      ).toBeTruthy();
    });

    describe('[TRANS-7] the Arabic stays, over what is said of its translation', () => {
      const { getArabicVerse } = jest.requireMock('../../../lib/translation') as { getArabicVerse: jest.Mock };
      /** The test ids of what the sheet scrolls, first to last. */
      const scrolled = () => {
        const ids: string[] = [];
        const walk = (n: { props: { testID?: string }; children: unknown[] }) => {
          if (n.props.testID) ids.push(n.props.testID);
          for (const c of n.children) if (c && typeof c === 'object') walk(c as never);
        };
        walk(screen.getByTestId('verse-scroll') as never);
        return [...new Set(ids)].filter((id) => /^(verse-arabic|verse-error|verse-retry|verse-translation|arabic-credit)$/.test(id));
      };
      const offlineOn = async (id: string | undefined, ayah = 280) => {
        getVerseText.mockImplementationOnce(() => Promise.reject(new ClearQuranError('NETWORK', 'offline')));
        render(wrap(<VerseSheet {...props({ page: 50, sura: 2, ayah })} translationId={id} />));
        await screen.findByTestId('verse-error', {}, { timeout: 10_000 });
      };

      it.each([['en.khattab'], ['en.sahih'], ['qe.urdu_junagarhi']])('%s: the ayah, then the message and Try again, then the Arabic’s source, all in what scrolls', async (id) => {
        await offlineOn(id);
        expect(await screen.findByText('arabic 2:280')).toBeTruthy();
        expect(scrolled()).toEqual(['verse-arabic', 'verse-error', 'verse-retry', 'arabic-credit']);
        // No translation's credit under what isn't one.
        expect(screen.queryByTestId('translation-credit')).toBeNull();
        expect(touchHandlingAncestor(screen.getByTestId('verse-scroll'))).toBeNull();
      });

      it.each([
        ['The Clear Quran®', 'en.khattab', true],
        ['Saheeh International', 'en.sahih', true],
        ['another translation', 'qe.urdu_junagarhi', true],
        ['The Clear Quran®, online', 'en.khattab', false],
        ['another translation, online', 'qe.urdu_junagarhi', false],
      ])('%s: the message is the sheet’s own words, so it stops growing where the header does', async (_what, id, offline) => {
        if (!offline) setNetworkState({ connected: true, type: 'wifi' });
        await offlineOn(id);
        const header = screen.getByText('Ayah 280').props.maxFontSizeMultiplier as number;
        expect(header).toBe(1.4);
        // Every text of it, the buttons' too.
        const texts = screen.getByTestId('verse-error').findAll((n: { type: unknown }) => n.type === 'Text') as { props: { maxFontSizeMultiplier?: number } }[];
        expect(texts.length).toBeGreaterThan(1);
        expect(texts.map((n) => n.props.maxFontSizeMultiplier)).toEqual(texts.map(() => header));
      });

      it('the words unread: the message alone, as before', async () => {
        getArabicVerse.mockImplementationOnce(() => Promise.reject(new Error('unreadable')));
        await offlineOn('en.khattab');
        expect(screen.queryByTestId('verse-arabic')).toBeNull();
        expect(screen.getByTestId('verse-retry')).toBeTruthy();
      });

      it('another ayah’s Arabic never stands under its reference', async () => {
        let give: (text: string) => void = () => undefined;
        await offlineOn('en.khattab');
        await screen.findByText('arabic 2:280');
        getArabicVerse.mockImplementationOnce(() => new Promise((r) => (give = r)));
        getVerseText.mockImplementationOnce(() => Promise.reject(new ClearQuranError('NETWORK', 'offline')));
        screen.rerender(wrap(<VerseSheet {...props({ page: 50, sura: 2, ayah: 281 })} translationId="en.khattab" />));
        await screen.findByTestId('verse-error', {}, { timeout: 10_000 });
        expect(screen.queryByText('arabic 2:280')).toBeNull();
        await act(async () => give('arabic 2:281'));
        expect(screen.getByText('arabic 2:281')).toBeTruthy();
        expect(screen.getByText('2:281')).toBeTruthy();
      });

      it('online, a verse that could not load says so by itself', async () => {
        setNetworkState({ connected: true, type: 'wifi' });
        await offlineOn('en.khattab');
        expect(screen.queryByTestId('verse-arabic')).toBeNull();
      });

      it('back online it is the verse again, its translation under it', async () => {
        getVerseText.mockImplementationOnce(() => Promise.reject(new ClearQuranError('NETWORK', 'offline'))).mockImplementationOnce(tcqVerse('O believers!'));
        render(wrap(<VerseSheet {...props({ page: 50, sura: 2, ayah: 280 })} translationId="en.khattab" />));
        await screen.findByText('arabic 2:280', {}, { timeout: 10_000 });
        await act(async () => setNetworkState({ connected: true, type: 'wifi' }));
        await screen.findByText('O believers!', {}, { timeout: 10_000 });
        expect(scrolled()).toEqual(['verse-arabic', 'verse-translation', 'arabic-credit']);
      });
    });
  });

  it('the picker lists "The Clear Quran® — Dr. Mustafa Khattab", English · theclearquran.org, and it can be chosen', async () => {
    const p = props({ page: 48, sura: 2, ayah: 282 });
    render(wrap(<VerseSheet {...p} />));
    await screen.findByText(/THE LAST WORDS/, {}, { timeout: 10_000 });
    fireEvent.press(screen.getByLabelText('More'));
    fireEvent.press(screen.getByText('Select translation'));
    expect(screen.getByText('theclearquran.org')).toBeTruthy();
    expect(screen.getByText('English · theclearquran.org')).toBeTruthy();
    expect(screen.getByText('Saheeh International — Noor International Center')).toBeTruthy();
    expect(screen.getByText('English · QuranEnc.com')).toBeTruthy();
    expect(screen.queryByText(/Not available yet/)).toBeNull();
    fireEvent.press(screen.getByText('The Clear Quran® — Dr. Mustafa Khattab'));
    expect(p.onChangeTranslation).toHaveBeenCalledWith('en.khattab');
  });
});

describe('VerseSheet: moving between verses', () => {
  const { getVerseText, peekVerseText, prefetchVerseNeighbours } = jest.requireMock('../../../lib/translation');
  afterEach(() => peekVerseText.mockReset().mockReturnValue(null));

  it('fetches the verses either side of the one shown, for its translation', async () => {
    prefetchVerseNeighbours.mockClear();
    render(wrap(<VerseSheet {...props({ page: 3, sura: 2, ayah: 6 })} translationId="en.khattab" />));
    await screen.findByTestId('verse-translation', {}, { timeout: 10_000 });
    expect(prefetchVerseNeighbours).toHaveBeenCalledWith({ page: 3, sura: 2, ayah: 6 }, 'en.khattab');
  });

  it('a verse fetched ahead shows in the first frame: no spinner, no wait', async () => {
    getVerseText.mockClear();
    peekVerseText.mockImplementation((sura: number, ayah: number, id: string) =>
      sura === 2 && ayah === 7 && id === 'en.khattab'
        ? { sura, ayah, arabic: 'x', translation: 'Already here.', translationName: 'The Clear Quran®' }
        : null,
    );
    render(wrap(<VerseSheet {...props({ page: 3, sura: 2, ayah: 7 })} translationId="en.khattab" />));
    // Straight from memory: no load at all, so no spinner. (The theme renders its children async.)
    expect(await screen.findByText('Already here.', {}, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getByTestId('translation-credit')).toBeTruthy();
    expect(getVerseText).not.toHaveBeenCalled();
  });
});

// The Play listing's own picture of the sheet (found Nov 30 2026): 67:3 with no pause mark on its first line, its small alifs cut flat.
describe('[WORD-3] a pause mark on the ayah’s first line', () => {
  const { AMIRI_PAUSE_MARK_ABOVE, AMIRI_SIDE_INK, amiriRoom, layoutV2 } = require('../../../theme/v2');
  const { getVerseText } = require('../../../lib/translation') as { getVerseText: jest.Mock };
  // The Arabic edition's own way: a mark after a space. Escapes: combining marks side by side get reordered.
  const MARKED = 'سبع طباقاً ۖ ما ترى ۚ من';
  const PLAIN = 'سبع طباقاً ما ترى من';
  const sheet = async (arabic: string, fontScale: number) => {
    getVerseText.mockResolvedValueOnce({ sura: 67, ayah: 3, arabic, translation: 'x', translationName: 'Saheeh International' });
    const window = Dimensions.get('window');
    jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale });
    render(wrap(<VerseSheet {...props({ page: 562, sura: 67, ayah: 3 })} />));
    const el = await screen.findByText(arabic.replace(/ (?=[\u06D6-\u06DC])/g, '\u00a0'), {}, { timeout: 10_000 });
    return { el, s: StyleSheet.flatten(el.props.style) as Record<string, number> };
  };
  afterEach(() => jest.restoreAllMocks());

  it.each([0.8, 1, 1.35, 2, 3.571])('text ×%s: it is whole, over the chip’s foot at most', async (fontScale) => {
    const { el, s } = await sheet(MARKED, fontScale);
    const grown = Math.min(fontScale, el.props.maxFontSizeMultiplier);
    expect(el.props.maxFontSizeMultiplier).toBe(2);
    const above = amiriRoom(s.fontSize * grown, s.lineHeight * grown).above;
    const ink = AMIRI_PAUSE_MARK_ABOVE * s.fontSize * grown;
    // The line alone has never held it: without the room above, its top was cut (half of it at the normal size).
    expect(above).toBeLessThan(ink);
    expect(above + (s.paddingTop ?? 0)).toBeGreaterThanOrEqual(ink);
    // The room is above the ayah, not in it: it moves up into the space under the chip, and down only by what doesn't fit there.
    expect(-(s.marginTop ?? 0)).toBe(Math.min(s.paddingTop, layoutV2.gutter));
    expect(s.paddingTop).toBeLessThanOrEqual(2 * layoutV2.gutter);
  });

  it('is held to its word: a line never ends between them, where the mark would begin the next and not be drawn', async () => {
    const { el } = await sheet(MARKED, 1);
    const drawn = [el.props.children].flat().join('');
    expect(drawn).not.toMatch(/ [\u06D6-\u06DC]/);
    expect(drawn.match(/\u00a0[\u06D6-\u06DC] /g)).toHaveLength(2);
  });

  // Seen on an SE (Nov 30 2026): at a line's start لِّـ had lost part of its shadda and kasra, and the room at the ayah's sides alone
  // changed nothing: the scroll view ended where the ayah did, and it draws nothing past its own frame.
  it.each([1, 3.571])('text ×%s: the ink past a line’s ends has its room, inside a scroll view as wide as the sheet', async (fontScale) => {
    const { s } = await sheet(MARKED, fontScale);
    const scroll = screen.getByTestId('verse-scroll').props;
    const [frame, content] = [StyleSheet.flatten(scroll.style), StyleSheet.flatten(scroll.contentContainerStyle)];
    expect(frame.marginHorizontal).toBe(-layoutV2.gutter);
    expect(content.paddingHorizontal).toBe(layoutV2.gutter);
    expect(s.paddingHorizontal).toBeGreaterThanOrEqual(AMIRI_SIDE_INK.end * s.fontSize * Math.min(fontScale, 2));
    expect(s.paddingHorizontal).toBeLessThanOrEqual(layoutV2.gutter);
    expect(s.marginHorizontal).toBe(-s.paddingHorizontal);
  });

  it('an ayah with none is as it was', async () => {
    const { s } = await sheet(PLAIN, 1);
    expect([s.paddingTop, s.marginTop].map((x) => x || 0)).toEqual([0, 0]);
    expect(s.textAlign).toBe('right');
  });
});
