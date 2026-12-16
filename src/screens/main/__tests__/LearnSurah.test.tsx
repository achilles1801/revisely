// Learn's player (BEHAVIOUR.md BEGIN-7): Listen plays the ayah three times at 0.75× in Al-Husary's Mu'allim recitation,
// Repeat adds a pause as long as it after each, another ayah or step stops what was playing, and leaving gives the
// player back as it was (the reader's Audio Options and reciter). The whole surah is in order, every ayah numbered, and the
// player is at the foot with "I can recite it", on an SE in the button's own row. And its words stay whole on an SE at the
// largest text: the steps wrap rather than clip, Learn next's name wraps beside its button (BEGIN-6).
import React from 'react';
import { Dimensions, ScrollView, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { textWidth } from '../../../../jest/textWidth';
import { arabicLines } from '../../../../jest/arabicLines';
import { AMIRI_PAUSE_MARK_ABOVE, amiriRoom, fontsV2, paletteV2 } from '../../../theme/v2';
import { setQuranWordsForTests } from '../../../lib/recite/quranWords';
import { quranWords, wordsData } from '../../../lib/recite/__fixtures__/quranWords';
import { LearnNextRow } from '../../../components/beginner/LearnNextRow';

const mockPalette = paletteV2(false, 'indigo');
jest.mock('../../../context/ThemeContext', () => ({ useTheme: () => ({ palette: mockPalette, theme: mockPalette, isDark: false }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <T>{name}</T> };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'l', Medium: 'm', Heavy: 'h' },
  NotificationFeedbackType: { Success: 's', Warning: 'w' },
}));
// The meanings on the phone, by ayah: none, unless a test puts some here.
let mockVerses: Record<number, { text: string; footnotes: string; version: string }> = {};
jest.mock('../../../lib/saheeh', () => ({
  ...jest.requireActual('../../../lib/saheeh'),
  peekSaheehVerse: (_sura: number, ayah: number) => mockVerses[ayah] ?? null,
  getSaheehVerse: () => Promise.reject(new Error('offline')),
}));
jest.mock('../../../lib/nowPlaying', () => ({ setPresenting: jest.fn() }));

type Listener = (s: { status: string; verse: unknown; owner?: string }) => void;
const mockRecitation = {
  state: { status: 'idle', verse: null as unknown, owner: undefined as string | undefined },
  options: { speed: 1.25, repeat: 1, pauseFactor: 0 },
  voice: 'alafasy:murattal',
  listeners: new Set<Listener>(),
  calls: [] as unknown[][],
  getState() {
    return this.state;
  },
  getOptions() {
    return this.options;
  },
  getVoice() {
    return this.voice;
  },
  setOptions(o: object) {
    this.calls.push(['setOptions', o]);
    this.options = { ...this.options, ...o };
  },
  setVoice(v: string) {
    this.calls.push(['setVoice', v]);
    this.voice = v;
  },
  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  },
  play(verse: unknown, advance: (v: unknown) => unknown, owner: string) {
    this.calls.push(['play', verse, advance(verse), owner]);
    this.state = { status: 'playing', verse, owner };
    this.listeners.forEach((l) => l(this.state));
  },
  pause() {
    this.calls.push(['pause']);
  },
  resume() {
    this.calls.push(['resume']);
  },
  stop(owner?: string) {
    this.calls.push(['stop', owner]);
    if (owner === undefined || this.state.owner === owner) {
      this.state = { status: 'idle', verse: null, owner: undefined };
      this.listeners.forEach((l) => l(this.state));
    }
  },
};
jest.mock('../../../lib/recitation', () => ({
  ...jest.requireActual('../../../lib/recitation'),
  getRecitation: () => mockRecitation,
}));

const mockNavigation = { goBack: jest.fn(), replace: jest.fn(), navigate: jest.fn() };
let mockSura = 108;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ key: 'learn', params: { sura: mockSura } }),
}));
jest.mock('../../../context/AppContext', () => ({
  useApp: () => ({ user: { id: 'u' }, pages: [], updatePages: jest.fn(async () => undefined) }),
}));

import LearnSurahScreen from '../LearnSurahScreen';

// useWindowDimensions reads Dimensions.get (Jest's own is 750 pt wide at text ×2).
let dims: jest.SpyInstance | null = null;
function at(width: number, height: number, fontScale = 1) {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale });
}
/** Majd's phone, and the SE the E2E boards use; AX5, Dynamic Type's largest. */
const PRO_MAX = [440, 956] as const;
const SE = [375, 667] as const;
const AX5 = 3.1;
beforeEach(() => at(...PRO_MAX));
afterEach(() => {
  dims?.mockRestore();
  dims = null;
});

beforeAll(() => setQuranWordsForTests(wordsData()));
afterAll(() => setQuranWordsForTests(null));
beforeEach(() => {
  mockRecitation.calls = [];
  mockRecitation.state = { status: 'idle', verse: null, owner: undefined };
});

async function open() {
  const view = render(<LearnSurahScreen />);
  await act(async () => undefined);
  return view;
}

const played = () => mockRecitation.calls.filter((c) => c[0] !== 'stop');

describe('[BEGIN-7] Learn’s player', () => {
  it('Listen: the ayah alone, three times at 0.75×, in Al-Husary’s Mu’allim recitation, as Learn’s own', async () => {
    await open();
    expect(screen.getByTestId('learn-arabic')).toBeTruthy();
    fireEvent.press(screen.getByTestId('learn-play'));
    expect(played()).toEqual([
      ['setVoice', 'husary:muallim'],
      ['setOptions', { speed: 0.75, repeat: 3, pauseFactor: 0 }],
      // This ayah alone: nothing follows it.
      ['play', { sura: 108, ayah: 1 }, null, 'learn-surah'],
    ]);
    // Playing, the button pauses.
    fireEvent.press(screen.getByTestId('learn-play'));
    expect(played().pop()).toEqual(['pause']);
  });

  it('Repeat: a pause as long as the ayah after each play; the next ayah stops what was playing', async () => {
    await open();
    fireEvent.press(screen.getByTestId('learn-step-repeat'));
    fireEvent.press(screen.getByTestId('learn-next-ayah'));
    fireEvent.press(screen.getByTestId('learn-play'));
    expect(played().slice(-2)).toEqual([
      ['setOptions', { speed: 0.75, repeat: 3, pauseFactor: 1 }],
      ['play', { sura: 108, ayah: 2 }, null, 'learn-surah'],
    ]);
    fireEvent.press(screen.getByTestId('learn-next-ayah'));
    expect(mockRecitation.state.status).toBe('idle');
  });

  it('leaving stops Learn’s recitation and gives the player back its options and reciter', async () => {
    const view = await open();
    fireEvent.press(screen.getByTestId('learn-play'));
    view.unmount();
    expect(mockRecitation.calls.slice(-3)).toEqual([
      ['stop', 'learn-surah'],
      ['setOptions', { speed: 1.25, repeat: 1, pauseFactor: 0 }],
      ['setVoice', 'alafasy:murattal'],
    ]);
  });

  it('Without looking hides the ayah, and the rest of the surah, until shown', async () => {
    await open();
    fireEvent.press(screen.getByTestId('learn-step-recall'));
    expect(screen.queryByTestId('learn-arabic')).toBeNull();
    expect(screen.queryByTestId('learn-play')).toBeNull();
    fireEvent.press(screen.getByTestId('learn-show'));
    expect(screen.getByTestId('learn-arabic')).toBeTruthy();
  });
});

// An-Nasr's third ayah has a jim after its fourth word, which is on the first or the second line, as the width has it.
describe('[BEGIN-7] the mushaf’s pause marks', () => {
  beforeEach(() => {
    mockSura = 110;
  });
  afterEach(() => {
    mockSura = 108;
  });
  const JIM = '\u00a0\u06DA';
  const words = (el: any): string => el.children.map((c: any) => (typeof c === 'string' ? c : words(c))).join('');
  /** The host Text that sets Amiri's line, of the chosen ayah or of another. */
  const line = (testID: string): { text: string; style: any } => {
    const all = screen.getByTestId(testID).findAll((n: any) => n.type === 'Text' && StyleSheet.flatten(n.props.style)?.fontFamily === fontsV2.arabic);
    return { text: words(all[0]), style: StyleSheet.flatten(all[0].props.style) };
  };

  it('are drawn in the chosen ayah and in the others, held to their word', async () => {
    await open();
    expect(words(screen.getByTestId('learn-arabic'))).not.toMatch(/[\u06D6-\u06DC]/);
    expect(words(screen.getByTestId('learn-ayah-3'))).toContain(JIM);
    fireEvent.press(screen.getByTestId('learn-ayah-3'));
    expect(words(screen.getByTestId('learn-arabic'))).toContain(JIM);
    expect(words(screen.getByTestId('learn-arabic')).split(' ')).toHaveLength(7);
  });

  it('VoiceOver and TalkBack are given the words and the number, without them', async () => {
    await open();
    fireEvent.press(screen.getByTestId('learn-ayah-3'));
    const label = screen.getByTestId('learn-arabic').props.accessibilityLabel as string;
    expect(label).not.toMatch(/[\u06D6-\u06DC]/);
    const data = wordsData();
    const v = data.uthmani.findIndex((_, i) => data.counts.slice(0, i).reduce((a, b) => a + b, 0) === quranWords().verseFirstWord(110, 3));
    expect(label).toBe(`${data.uthmani[v]} \ufd3f٣\ufd3e`);
  });

  // The usual text and up to iPhone's largest: the line and the room above it hold a mark on the first line, which stays in
  // its card, and at the usual text nothing under it moves.
  it.each([0.8, 1, 1.35, 2, 3.1, 3.571])('text ×%s: a mark on the first line clips nowhere and stays in its card', async (scale) => {
    at(...SE, scale);
    await open();
    for (const id of ['learn-ayah', 'learn-ayah-3']) {
      if (id === 'learn-ayah') fireEvent.press(screen.getByTestId('learn-ayah-3'));
      else fireEvent.press(screen.getByTestId('learn-ayah-1'));
      const { text, style } = line(id);
      expect(text).toContain(JIM);
      const ink = AMIRI_PAUSE_MARK_ABOVE * style.fontSize * scale;
      const above = amiriRoom(style.fontSize * scale, style.lineHeight * scale).above;
      expect(above + style.paddingTop).toBeGreaterThanOrEqual(ink);
      const card = StyleSheet.flatten(screen.getByTestId(id).props.style);
      // Never out of its card, and nothing moves while the card's own padding is enough.
      expect(-style.marginTop).toBeLessThanOrEqual(card.paddingVertical);
      expect(-style.marginTop).toBe(Math.min(style.paddingTop, card.paddingVertical));
    }
  });

  it('an ayah with none has no room added', async () => {
    await open();
    expect([line('learn-ayah').style.paddingTop, line('learn-ayah-2').style.paddingTop]).toEqual([0, 0]);
  });
});

describe('[BEGIN-7] the whole surah, in order and numbered', () => {
  /** The ayahs as they stand, top to bottom: "2" the chosen one, "1" another. */
  const order = () =>
    screen
      .getAllByTestId(/^learn-ayah(-\d+)?$/)
      .map((el) => (el.props.testID === 'learn-ayah' ? 'chosen' : el.props.testID.replace('learn-ayah-', '')));
  const words = (el: { findAllByType?: unknown; props: any } | any): string =>
    el.children.map((c: any) => (typeof c === 'string' ? c : words(c))).join('');

  it('an ayah chosen stays in its place among the others', async () => {
    await open();
    expect(order()).toEqual(['chosen', '2', '3']);
    fireEvent.press(screen.getByTestId('learn-next-ayah'));
    expect(order()).toEqual(['1', 'chosen', '3']);
    fireEvent.press(screen.getByTestId('learn-ayah-3'));
    expect(order()).toEqual(['1', '2', 'chosen']);
  });

  it('every ayah has its number, the hidden ones too', async () => {
    await open();
    expect(words(screen.getByTestId('learn-arabic'))).toMatch(/^إِنَّ.*\u00a0\ufd3f١\ufd3e$/);
    expect(words(screen.getByTestId('learn-ayah-2'))).toContain('\ufd3f٢\ufd3e');
    expect(words(screen.getByTestId('learn-ayah-3'))).toContain('\ufd3f٣\ufd3e');
    fireEvent.press(screen.getByTestId('learn-step-recall'));
    // Alone, between right-to-left marks: with no word beside it, it would take the app's direction and face outwards.
    expect(words(screen.getByTestId('learn-ayah-2'))).toBe('\u200f\ufd3f٢\ufd3e\u200f');
    expect(words(screen.getByTestId('learn-ayah'))).toContain('\u200f\ufd3f١\ufd3e\u200f');
    expect(words(screen.getByTestId('learn-surah'))).not.toMatch(/ٱلْكَوْثَرَ|وَٱنْحَرْ|ٱلْأَبْتَرُ/);
  });

  it('its words and numbers clip no haraka', async () => {
    await open();
    const lines = arabicLines(screen.getByTestId('learn-surah') as never);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.filter((l) => l.clip)).toEqual([]);
  });

  it('choosing another brings it to the top, until they scroll themselves; the first, the page’s top', async () => {
    await open();
    const scrollTo = jest.spyOn(ScrollView.prototype as any, 'scrollTo').mockImplementation(() => undefined);
    const laidOut = (y: number, height = 120) => ({ nativeEvent: { layout: { x: 0, y, width: 440, height } } });
    fireEvent(screen.getByTestId('learn-ayah-2'), 'layout', laidOut(300));
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('learn-next-ayah'));
    fireEvent(screen.getByTestId('learn-ayah'), 'layout', laidOut(280));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 280, animated: true });
    // Its meaning arriving moves it: still followed.
    fireEvent(screen.getByTestId('learn-ayah'), 'layout', laidOut(310));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 310, animated: true });
    scrollTo.mockClear();
    fireEvent(screen.getByTestId('learn-surah'), 'scrollBeginDrag', {});
    fireEvent(screen.getByTestId('learn-ayah'), 'layout', laidOut(330));
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('learn-previous'));
    fireEvent(screen.getByTestId('learn-ayah'), 'layout', laidOut(90));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 0, animated: true });
    // Another step makes what is above it taller or shorter: brought back too.
    fireEvent.press(screen.getByTestId('learn-next-ayah'));
    fireEvent(screen.getByTestId('learn-surah'), 'scrollBeginDrag', {});
    scrollTo.mockClear();
    fireEvent.press(screen.getByTestId('learn-step-recall'));
    fireEvent(screen.getByTestId('learn-ayah'), 'layout', laidOut(64));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 64, animated: true });
    scrollTo.mockRestore();
  });
});

describe('[BEGIN-7] [TRANS-2] QuranEnc’s credit is once, after the last ayah', () => {
  const verse = (n: number) => ({ text: `Meaning ${n}`, footnotes: '', version: '1.1.2' });
  /** The surah's ayahs and the credit as they stand, top to bottom. */
  const down = () => within(screen.getByTestId('learn-surah')).getAllByTestId(/^(learn-ayah(-\d+)?|learn-credit)$/).map((el) => el.props.testID as string);
  beforeEach(() => {
    mockVerses = { 1: verse(1), 2: verse(2), 3: verse(3) };
  });
  afterEach(() => {
    mockVerses = {};
  });

  it('below the last ayah, whichever is chosen, and never under the ayah itself', async () => {
    await open();
    for (const n of [1, 2, 3]) {
      expect([n, screen.getAllByTestId('learn-credit').length]).toEqual([n, 1]);
      expect(down()[down().length - 1]).toBe('learn-credit');
      expect(within(screen.getByTestId('learn-ayah')).queryByTestId('learn-credit')).toBeNull();
      expect(screen.getByTestId('learn-credit').props.children[0]).toBe('Saheeh International, issued by Noor International Center · v1.1.2');
      if (n < 3) fireEvent.press(screen.getByTestId('learn-next-ayah'));
    }
  });

  it('only with a meaning on screen: not when every meaning is hidden (Without looking), and again when one is shown', async () => {
    await open();
    fireEvent.press(screen.getByTestId('learn-step-recall'));
    expect(screen.queryByTestId('learn-credit')).toBeNull();
    fireEvent.press(screen.getByTestId('learn-show'));
    expect(screen.getAllByTestId('learn-credit')).toHaveLength(1);
    fireEvent.press(screen.getByTestId('learn-step-listen'));
    expect(screen.getAllByTestId('learn-credit')).toHaveLength(1);
  });

  it('not with no meaning on the phone', async () => {
    mockVerses = {};
    await open();
    expect(screen.queryByTestId('learn-credit')).toBeNull();
  });

  it('one meaning on the phone is enough for it, and the others’ ayahs have none of their own', async () => {
    mockVerses = { 3: verse(3) };
    await open();
    expect(screen.getAllByTestId('learn-credit')).toHaveLength(1);
  });
});

describe('[BEGIN-7] the player is at the foot with “I can recite it”, never inside the surah', () => {
  const CASES: [string, readonly [number, number], number][] = [
    ['a Pro Max', PRO_MAX, 1],
    ['a Pro Max at the largest text', PRO_MAX, AX5],
    ['an SE', SE, 1],
    ['an SE at the largest text', SE, AX5],
    ['a small Android', [320, 640], 1],
  ];
  it.each(CASES)('%s', async (_name, size, scale) => {
    at(...size, scale);
    await open();
    for (const step of ['listen', 'repeat', 'recall']) {
      fireEvent.press(screen.getByTestId(`learn-step-${step}`));
      const foot = within(screen.getByTestId('learn-foot'));
      const inside = within(screen.getByTestId('learn-surah'));
      for (const id of ['learn-previous', 'learn-next-ayah', 'learn-recite', ...(step === 'recall' ? [] : ['learn-play'])]) {
        expect([step, id, foot.queryByTestId(id) != null, inside.queryByTestId(id) != null]).toEqual([step, id, true, false]);
      }
    }
  });

  const foot = () => StyleSheet.flatten(screen.getByTestId('learn-foot').props.style);

  it('with room, the reciter’s line is between the player and the button', async () => {
    await open();
    expect(foot().flexDirection).not.toBe('row');
    expect(within(screen.getByTestId('learn-foot')).getByTestId('learn-voice').props.children).toBe('Al-Husary · Mu\'allim, slowly, three times each');
  });

  it.each(CASES.filter(([, size, scale]) => size !== PRO_MAX || scale > 1))('%s: the foot is the player and the button, the reciter’s line ends the surah', async (_name, size, scale) => {
    at(...size, scale);
    await open();
    // One row, the button going under the player by itself when its words don't fit beside.
    expect(foot()).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    expect(within(screen.getByTestId('learn-foot')).queryByTestId('learn-voice')).toBeNull();
    expect(within(screen.getByTestId('learn-surah')).getByTestId('learn-voice')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('learn-recite').props.style)).toMatchObject({ flexGrow: 1, flexShrink: 0 });
  });

  it('on an SE the one row fits, and is no taller than the button was by itself', async () => {
    at(...SE);
    await open();
    const row = StyleSheet.flatten(screen.getByTestId('learn-player').props.style);
    const play = StyleSheet.flatten(screen.getByTestId('learn-play').props.style);
    const button = StyleSheet.flatten(screen.getByTestId('learn-recite').props.style);
    const player = 2 * 28 + play.width + 2 * row.gap;
    const words = textWidth('I can recite it', 'title@17') * (15 / 17) + 2 * button.paddingHorizontal;
    expect(player + foot().columnGap + words).toBeLessThanOrEqual(375 - 2 * foot().paddingHorizontal);
    expect(Math.max(play.height, button.minHeight)).toBe(48);
    // As it was: the button's 48 between 10 above and 16 below.
    expect([foot().paddingTop, foot().paddingBottom]).toEqual([10, 16]);
  });

  it('the steps stay at the top, over the surah and never in it, at every text size', async () => {
    // Never a sticky header: on Android it stayed where it had been scrolled to once the surah was shorter, over the ayahs.
    for (const [, size, scale] of CASES) {
      at(...size, scale);
      await open();
      expect([screen.queryByTestId('learn-steps') != null, within(screen.getByTestId('learn-surah')).queryByTestId('learn-steps') != null]).toEqual([true, false]);
      expect(screen.getByTestId('learn-surah').props.stickyHeaderIndices).toBeUndefined();
      screen.unmount();
    }
  });

  it('a line under the steps once the surah is scrolled under them, none at rest, and nothing moves for it', async () => {
    for (const [, size, scale] of CASES) {
      at(...size, scale);
      await open();
      const bar = () => StyleSheet.flatten(screen.getByTestId('learn-steps-bar').props.style);
      const scrolledTo = (y: number) => fireEvent.scroll(screen.getByTestId('learn-surah'), { nativeEvent: { contentOffset: { x: 0, y } } });
      const rest = bar();
      expect([rest.borderBottomWidth, rest.borderBottomColor]).toEqual([StyleSheet.hairlineWidth, 'transparent']);
      // Pulled down, or only the space above the hint under them: still none.
      for (const y of [-40, 0, 4]) {
        scrolledTo(y);
        expect(bar().borderBottomColor).toBe('transparent');
      }
      scrolledTo(120);
      expect(bar()).toEqual({ ...rest, borderBottomColor: mockPalette.separator });
      scrolledTo(0);
      expect(bar()).toEqual(rest);
      screen.unmount();
    }
  });

  it('at the largest text the steps are one line on an SE, their words whole', async () => {
    at(...SE, AX5);
    await open();
    const chips = StyleSheet.flatten(screen.getByTestId('learn-steps').props.style);
    const steps = ['listen', 'repeat', 'recall'] as const;
    let total = 2 * chips.gap;
    for (const step of steps) {
      const chip = screen.getByTestId(`learn-step-${step}`);
      const word = within(chip).UNSAFE_getByType(Text);
      expect(word.props.numberOfLines).toBeUndefined();
      total += textWidth(word.props.children, 'title@17', word.props.maxFontSizeMultiplier) * (15 / 17) + 2 * StyleSheet.flatten(chip.props.style).paddingHorizontal;
    }
    expect(total).toBeLessThanOrEqual(375 - 2 * 16);
  });
});

describe('[BEGIN-6] [BEGIN-7] words stay whole at the largest text', () => {
  it('the steps wrap onto another line rather than clip, and no Learn text is held to a number of lines', async () => {
    await open();
    expect(StyleSheet.flatten(screen.getByTestId('learn-steps').props.style)).toMatchObject({ flexWrap: 'wrap' });
    // Learn's own words (the bar's title and the buttons' labels are the shared components', made to fit).
    for (const el of screen.getByTestId('learn-surah').findAllByType(Text)) expect(el.props.numberOfLines).toBeUndefined();
  });

  it('Learn next: 0, 1, a few and all but one learned; the name wraps beside its button, never pushing it off', () => {
    for (const learned of [0, 1, 7, 37]) {
      const view = render(<LearnNextRow sura={83} learned={learned} onLearn={() => undefined} />);
      expect(screen.getByTestId('learn-next-learned').props.children).toBe(`${learned} of 38 learned`);
      const name = screen.getByTestId('learn-next-name');
      expect(name.props.numberOfLines).toBeUndefined();
      expect(StyleSheet.flatten(name.parent?.parent?.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
      view.unmount();
    }
  });
});
