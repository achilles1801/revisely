// Home's ring as the button (BEHAVIOUR.md HOME-15, Revisely Dev; Majd, Dec 2 2026: "“Today ›” inside the ring: Chosen"): for each kind
// of user, what is under the ring (one title, one line, one button) and what the ring opens; VoiceOver; Arabic; and the store app's ring
// as it was.
import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@expo/vector-icons', () => {
  const { Text } = jest.requireActual('react-native');
  return { Ionicons: ({ name, testID }: { name: string; testID?: string }) => <Text testID={testID ?? `icon-${name}`}>{name}</Text> };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../../context/AppContext', () => ({ useApp: () => ({ user: null }) }));

import { DesignProvider } from '../../../../design/DesignContext';
import { ThemeProvider } from '../../../../context/ThemeContext';
import { i18n } from '../../../../i18n';
import { ayahsOnPage } from '../../../../lib/ayahKeys';
import { memorizingToday, type TodaysItem } from '../../../../lib/memorizing/today';
import type { MemorizingPrefs } from '../../../../lib/memorizing/prefs';
import type { MemorizingSession } from '../../../../lib/memorizing/session';
import { todayLines, tomorrowLine, type TodayStatus } from '../../../../lib/todayLines';
import { amiriRoom, arabicFullV2 } from '../../../../theme/v2';
import { allOf, find, flatStyle, heightOf, lineWidth, tooWide, type HostNode } from '../../../../../jest/staticFit';
import { INNER_INSET, INNER_STROKE } from '../../../memorizing/HomeMemorizing';
import { RING_SIZE, TodayRing } from '../TodayRing';

const PHONES = { SE: { width: 375, height: 667 }, 'Pro Max': { width: 440, height: 956 } } as const;
const SIZES = { usual: 1, largest: 3.12 } as const;
const HIDDEN = { includeHiddenElements: true } as const;
const MONDAY = '2026-11-30';
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const PREFS: MemorizingPrefs = { goal: { kind: 'pages', n: 0.5 }, rest: [], hidden: false, pausedOn: null, past: [] };
const whole = (...pages: number[]): TodaysItem => ({ day: MONDAY, pages });
const SESSION: MemorizingSession = { v: 1, id: 'a', day: MONDAY, startedAt: 1, endedAt: 2, timedSecs: 0, heldSecs: 240, pages: [378], ayahs: [], recordings: [], takes: [], listened: null };
/** Nothing, one ayah, a few, many; worked on, nothing marked (and the most minutes a goal can be); a rest day; back after weeks (first words and all). */
const STATES: Record<string, Partial<Parameters<typeof memorizingToday>[0]>> = {
  zero: {},
  one: { items: [{ day: MONDAY, pages: [2], verses: ayahsOnPage(2).slice(0, 1) }] },
  few: { prefs: { ...PREFS, goal: { kind: 'ayahs', n: 100 } }, items: [{ day: MONDAY, pages: [578], verses: ayahsOnPage(578).slice(0, 7) }] },
  many: { prefs: { ...PREFS, goal: { kind: 'pages', n: 20 } }, items: [whole(...range(1, 40))] },
  over: { items: [whole(578)] },
  worked: { sessions: [SESSION] },
  workedMinutes: { prefs: { ...PREFS, goal: { kind: 'minutes', n: 480 } }, sessions: [SESSION, { ...SESSION, id: 'b', timedSecs: 460 * 60 }] },
  workedStreak: { sessions: [SESSION], streak: { days: 365, longest: 400, waiting: false } },
  overStreak: { items: [whole(...range(1, 19))], streak: { days: 400, longest: 400, waiting: false } },
  waits: { streak: { days: 400, longest: 400, waiting: true } },
  onBreak: { prefs: { ...PREFS, pausedOn: MONDAY, past: [{ to: '2026-11-29', rest: [], paused: false }] }, streak: { days: 400, longest: 400, waiting: false } },
  rest: { prefs: { ...PREFS, rest: [1] } },
  back: { lastDay: '2026-11-01' },
};
// Al-Muddaththir's 2nd page and Al-Mutaffifin: among the longest places there are.
const LONGEST = ayahsOnPage(576)[0];
const mem = (state: keyof typeof STATES, leftOff = LONGEST) => memorizingToday({ prefs: PREFS, items: [], leftOff, lastDay: '2026-11-29', today: MONDAY, ...STATES[state] })!;

async function ring(over: Partial<React.ComponentProps<typeof TodayRing>> = {}, status: TodayStatus = 'not_started', pages = range(562, 581), done: number[] = []) {
  const doneSet = new Set(done);
  const props: React.ComponentProps<typeof TodayRing> = {
    name: 'Maryam', initial: 'M', status, done: doneSet, streak: 12, onPrimary: jest.fn(), onJump: jest.fn(), catchUp: null, onCarryOver: jest.fn(), carrying: false,
    lines: todayLines(status, pages, doneSet, 0, 0, undefined, 0), onMemorize: jest.fn(), onTimeline: jest.fn(), ...over,
  };
  const r = render(
    <DesignProvider initial={{}}>
      <ThemeProvider>
        <TodayRing {...props} />
      </ThemeProvider>
    </DesignProvider>,
  );
  await act(async () => {});
  return { props, tree: r.toJSON() as unknown as HostNode };
}
const ids = () => screen.queryAllByTestId(/^(today-(ring|summary|cta|buttons|memorize|timeline|carry-over|ahead)|memorizing-(lines|hadith))$/, HIDDEN).map((el) => el.props.testID as string);


beforeEach(() => AsyncStorage.setItem('@revisely_theme_v2', 'dark'));
afterEach(async () => {
  await i18n.changeLanguage('en');
});

const opens = (over: Partial<React.ComponentProps<typeof TodayRing>> = {}, status: TodayStatus = 'not_started', pages = range(562, 581), done: number[] = []) =>
  ring({ ringOpens: true, ...over }, status, pages, done);
/** What is under the ring, in order. */
const under = () => screen.queryAllByTestId(/^(today-(ring-button|title|detail|cta|memorize|buttons|timeline|carry-over|ahead)|memorizing-(lines|hadith))$/).map((el) => el.props.testID as string);
const text = (id: string) => (screen.queryByTestId(id)?.props.children ?? null) as unknown;
const openSheet = () => fireEvent.press(screen.getByTestId('today-ring-button'));
const gone = () => act(() => screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.()));

describe('[HOME-15] for each kind of user: one title, one line, one button, and the ring that opens Today', () => {
  it('first day: Start revision', async () => {
    await opens({ streak: 0 }, 'not_started', range(582, 586));
    expect(under()).toEqual(['today-ring-button', 'today-title', 'today-detail', 'today-cta']);
    expect(screen.getByTestId('today-ring-opens', HIDDEN)).toBeTruthy();
  });
  it('no goal, and a goal not yet begun: the revision’s button alone; the goal is in Today', async () => {
    await opens();
    expect(under()).toEqual(['today-ring-button', 'today-title', 'today-detail', 'today-cta']);
    screen.unmount();
    await opens({ memorizing: mem('zero') });
    expect(under()).toEqual(['today-ring-button', 'today-title', 'today-detail', 'today-cta']);
  });
  it('mid-revision, and all 30 juz: Continue', async () => {
    await opens({ memorizing: mem('zero') }, 'partial', range(562, 570), [562, 563, 564, 565]);
    expect(under()).toEqual(['today-ring-button', 'today-title', 'today-detail', 'today-cta']);
    screen.unmount();
    await opens({}, 'partial', range(102, 121), range(102, 113));
    expect(under()).toEqual(['today-ring-button', 'today-title', 'today-detail', 'today-cta']);
  });
  it('[HOME-16] done with the goal left: no goal line and no Memorize under the ring; the goal is in its card', async () => {
    const m = mem('zero');
    await opens({ memorizing: m }, 'completed', range(562, 570), range(562, 570));
    expect(under()).toEqual(['today-ring-button', 'today-title']);
    expect(screen.getByTestId('today-active-goal')).toHaveTextContent('Today’s goal: Half a page');
  });
  it('done with nothing left, a rest day, and revising ahead: no button', async () => {
    await opens({ memorizing: mem('over') }, 'completed', range(562, 570), range(562, 570));
    expect(under().filter((id) => /cta|memorize/.test(id))).toEqual([]);
    screen.unmount();
    await opens({ memorizing: mem('rest') }, 'completed', range(562, 570), range(562, 570));
    expect(under().filter((id) => /cta|memorize/.test(id))).toEqual([]);
    screen.unmount();
    await opens({ ahead: { lead: 'tomorrow', first: 571 }, onAhead: jest.fn() }, 'completed', range(562, 570), range(562, 570));
    expect(under()).toEqual(['today-ring-button', 'today-title']);
  });
  it('back after days: the catch-up is in Today, not under the ring', async () => {
    const { props } = await opens({ catchUp: { title: '40 pages from 2 days', label: '40 pages from 2 days' } });
    expect(under()).not.toContain('today-carry-over');
    openSheet();
    fireEvent.press(screen.getByTestId('today-sheet-carry-over'));
    gone();
    expect(props.onCarryOver).toHaveBeenCalledTimes(1);
  });
  it('a beginner’s line stays under it', async () => {
    const { Text } = jest.requireActual('react-native');
    await opens({ footer: <Text testID="beginner-line">Learn Al-Ikhlas next</Text> });
    expect(screen.getByTestId('beginner-line')).toBeTruthy();
  });
  it('no Timeline and no hadith on Home', async () => {
    await opens({ memorizing: mem('zero') }, 'completed', range(562, 570), range(562, 570));
    expect(screen.queryByTestId('today-timeline')).toBeNull();
    expect(screen.queryByTestId('memorizing-hadith')).toBeNull();
    expect(screen.queryByTestId('today-buttons')).toBeNull();
  });
});

describe('[HOME-15] what the ring opens', () => {
  it('the revision with Change (Jump to), the next day ahead; each acts once the sheet has gone', async () => {
    const { props } = await opens({ memorizing: mem('zero'), ahead: { lead: 'tomorrow', first: 571 }, onAhead: jest.fn() }, 'completed', range(562, 570), range(562, 570));
    openSheet();
    expect(screen.getByTestId('today-sheet')).toBeTruthy();
    for (const id of ['today-sheet-revision', 'today-sheet-ahead']) expect(screen.getByTestId(id)).toBeTruthy();
    fireEvent.press(screen.getByTestId('today-sheet-revision'));
    expect(props.onJump).not.toHaveBeenCalled();
    gone();
    expect(props.onJump).toHaveBeenCalledTimes(1);
    openSheet();
    fireEvent.press(screen.getByTestId('today-sheet-ahead'));
    gone();
    expect(props.onAhead).toHaveBeenCalledTimes(1);
  });
  it('VoiceOver: the ring is a button that says today and that it opens it', async () => {
    const { props } = await opens();
    const button = screen.getByTestId('today-ring-button');
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe(`Today: ${props.lines.label}`);
    expect(button.props.accessibilityHint).toBe('Opens today');
  });
  it('in Arabic, right to left: its words are Arabic', async () => {
    await i18n.changeLanguage('ar');
    await opens();
    expect(screen.getByTestId('today-ring-opens', HIDDEN).props.children).toMatch(/^اليوم/);
    expect(screen.getByTestId('today-ring-button').props.accessibilityHint).toBe('يفتح اليوم');
  });
  it('light and dark draw the same parts', async () => {
    await opens();
    const dark = under();
    screen.unmount();
    await AsyncStorage.setItem('@revisely_theme_v2', 'light');
    await opens();
    expect(under()).toEqual(dark);
  });
});

it('[HOME-15] the store app’s ring is as it was: no Today in it, the two buttons, Timeline and the hadith with a goal', async () => {
  await ring({ memorizing: mem('zero') }, 'not_started');
  expect(screen.queryByTestId('today-ring-button')).toBeNull();
  expect(screen.queryByTestId('today-ring-opens', HIDDEN)).toBeNull();
  for (const id of ['today-buttons', 'today-timeline', 'memorizing-hadith']) expect(screen.getByTestId(id)).toBeTruthy();
});

describe('[HOME-16] once today is done: tomorrow under the ring, and memorizing in its card alone (Majd, Dec 7 2026)', () => {
  const TOMORROW = { text: 'Tomorrow ·\u00a0Yusuf, 14th page ·\u00a010\u00a0pages', label: 'Tomorrow, Yusuf, 14th page, 10 pages' };
  const ACTIVE = { name: 'Memorizing Al-Isra', progress: '1.8 of 11.7 pages · 9.9 left', fraction: 0.15, onOpen: jest.fn(), onContinue: jest.fn() };

  it('“Done for today”, then tomorrow’s line, which opens Today; no button; before it is done, today as now', async () => {
    await opens({ tomorrow: TOMORROW }, 'completed', range(562, 570), range(562, 570));
    expect(screen.getByTestId('today-title')).toHaveTextContent('Done for today');
    expect(screen.getByTestId('today-tomorrow')).toHaveTextContent(/^Tomorrow · Yusuf, 14th page · 10 pages/);
    expect(screen.getByTestId('today-tomorrow').props.accessibilityLabel).toBe('Tomorrow, Yusuf, 14th page, 10 pages');
    expect(screen.queryByTestId('today-cta')).toBeNull();
    fireEvent.press(screen.getByTestId('today-tomorrow'));
    await act(async () => {});
    const sheet = screen.UNSAFE_getAllByType(Modal).find((m: { props: { visible?: boolean } }) => m.props.visible);
    expect(sheet).toBeTruthy();
    screen.unmount();
    await opens({ tomorrow: TOMORROW }, 'partial', range(562, 570), [562, 563]);
    expect(screen.queryByTestId('today-tomorrow')).toBeNull();
    expect(under()).toEqual(['today-ring-button', 'today-title', 'today-detail', 'today-cta']);
  });

  it('the card holds the goal: its line under the bar, Continue to the page; on a break its button is I’m back and ends it', async () => {
    const m = mem('waits');
    const { props } = await opens({ memorizing: m, activeSurah: ACTIVE, tomorrow: TOMORROW }, 'completed', range(562, 570), range(562, 570));
    expect(screen.getByTestId('today-active-name')).toHaveTextContent('Memorizing Al-Isra');
    // The goal alone: never the days in a row (Majd, Dec 7 2026: "we don't need to represent streaks in sentence format").
    expect(screen.getByTestId('today-active-goal')).toHaveTextContent(/^Today’s goal: Half a page$/);
    expect(screen.queryByTestId('today-memorize')).toBeNull();
    fireEvent.press(screen.getByTestId('today-active-continue'));
    expect(ACTIVE.onContinue).toHaveBeenCalledTimes(1);
    expect(props.onMemorize).not.toHaveBeenCalled();
    screen.unmount();
    const paused = mem('onBreak');
    const second = await opens({ memorizing: paused, activeSurah: ACTIVE }, 'completed', range(562, 570), range(562, 570));
    expect(screen.getByTestId('today-active-continue')).toHaveTextContent(paused.button);
    fireEvent.press(screen.getByTestId('today-active-continue'));
    expect(second.props.onMemorize).toHaveBeenCalledWith(paused.page);
  });

  it('with no surah chosen, the same card for the goal (where it left off, Memorize), and Choose a surah under it', async () => {
    const m = mem('zero');
    const { props } = await opens({ memorizing: m, onChooseSurah: jest.fn() }, 'completed', range(562, 570), range(562, 570));
    expect(screen.getByTestId('today-active-name')).toHaveTextContent('Memorizing');
    expect(screen.getByTestId('today-active-progress')).toHaveTextContent(m.place);
    expect(screen.getByTestId('today-active-continue')).toHaveTextContent('Memorize');
    fireEvent.press(screen.getByTestId('today-active-continue'));
    expect(props.onMemorize).toHaveBeenCalledWith(m.page);
    expect(screen.getByTestId('today-choose-surah')).toBeTruthy();
  });

  it('Today, the sheet the ring opens, has none of memorizing (“it’s redundant since we already show it on home”); the goal’s offer stays', async () => {
    const { Text } = jest.requireActual('react-native');
    for (const extra of [{ activeSurah: ACTIVE }, { onChooseSurah: jest.fn() }]) {
      await opens({ memorizing: mem('waits'), ...extra, ahead: { lead: 'tomorrow', first: 571 }, onAhead: jest.fn(), tomorrow: TOMORROW }, 'completed', range(562, 570), range(562, 570));
      // Home's card is there.
      expect(screen.getAllByTestId('today-active-name')).toHaveLength(1);
      openSheet();
      const sheet = within(screen.getByTestId('today-sheet'));
      expect(sheet.queryAllByTestId(/memoriz|active|choose-surah|goal/)).toEqual([]);
      expect(sheet.queryByText(/Memorize|Today’s goal|Al-Isra/)).toBeNull();
      for (const id of ['today-sheet-revision', 'today-sheet-ahead']) expect(sheet.getByTestId(id)).toBeTruthy();
      screen.unmount();
    }
    // No goal yet: its offer is in Today (Home doesn't show it).
    // Today draws its own line from the offer's actions, which it runs once it has gone (SHEET-1).
    await opens(
      { goalLine: <Text testID="goal-offer">Set a memorizing goal</Text>, goalOffer: { onSet: jest.fn(), onDismiss: jest.fn() } },
      'completed',
      range(562, 570),
      range(562, 570),
    );
    expect(screen.queryByTestId('goal-offer')).toBeNull();
    expect(screen.queryByTestId('home-set-goal-line')).toBeNull();
    openSheet();
    expect(within(screen.getByTestId('today-sheet')).getByTestId('home-set-goal-line')).toBeTruthy();
  });

  it('a goal reached, or a rest day of memorizing, says so in the card', async () => {
    await opens({ memorizing: mem('over'), activeSurah: ACTIVE }, 'completed', range(562, 570), range(562, 570));
    expect(String(screen.getByTestId('today-active-goal').props.children)).toMatch(/today, goal/);
    screen.unmount();
    await opens({ memorizing: mem('rest'), activeSurah: ACTIVE }, 'completed', range(562, 570), range(562, 570));
    expect(screen.getByTestId('today-active-goal')).toHaveTextContent('Rest day for memorizing');
  });
});

describe.each(Object.keys(PHONES) as (keyof typeof PHONES)[])('[HOME-16] on an %s', (phone) => {
  describe.each(['en', 'ar'] as const)('in %s', (lang) => {
    it.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('at the %s text: tomorrow’s line and the card’s goal have no word wider than their line, nothing cut', async (size) => {
      await i18n.changeLanguage(lang);
      const { width } = PHONES[phone];
      jest.spyOn(Dimensions, 'get').mockReturnValue({ ...PHONES[phone], scale: 3, fontScale: SIZES[size] });
      // Among the longest places there are, what is left of a long day, and the longest goal line (a 400-day streak waiting for today).
      const tomorrow = tomorrowLine({ kind: 'pages', first: 576, count: 20, left: true });
      const active = { name: 'Memorizing Al-Muddaththir', progress: '1.8 of 11.7 pages · 9.9 left', fraction: 0.15, onOpen: jest.fn(), onContinue: jest.fn() };
      const { tree } = await opens({ memorizing: mem('waits'), activeSurah: active, tomorrow }, 'completed', range(562, 570), range(562, 570));
      const room = width - 48;
      const line = find(tree, 'today-tomorrow')!;
      expect(tooWide(line, room, SIZES[size])).toEqual([]);
      const text = allOf(line, 'Text')[0];
      // Two lines at most, then it shrinks to fit: never cut, never a word alone off the screen.
      expect(text.props.numberOfLines).toBe(2);
      const card = find(tree, 'today-active-surah')!;
      expect(tooWide(card, room, SIZES[size])).toEqual([]);
      expect(find(tree, 'today-active-goal')!.props.numberOfLines ?? null).toBeNull();
    });
  });
});

describe.each(Object.keys(PHONES) as (keyof typeof PHONES)[])('[SCHED-2] the day an account’s juz a day changes, on an %s', (phone) => {
  describe.each(['en', 'ar'] as const)('in %s', (lang) => {
    it.each(Object.keys(SIZES) as (keyof typeof SIZES)[])('at the %s text: one grey line under today’s, on both rings, before and after today is done; never cut', async (size) => {
      await i18n.changeLanguage(lang);
      jest.spyOn(Dimensions, 'get').mockReturnValue({ ...PHONES[phone], scale: 3, fontScale: SIZES[size] });
      const note = i18n.t('home.today.juzDaysChange');
      for (const show of [opens, ring]) {
        for (const status of ['not_started', 'completed'] as const) {
          const { tree } = await show({ note }, status, range(562, 570), status === 'completed' ? range(562, 570) : []);
          expect(within(screen.getByTestId('today-summary')).getByTestId('today-note')).toHaveTextContent(note);
          const line = find(tree, 'today-note')!;
          expect(line.props.numberOfLines ?? null).toBeNull();
          expect(tooWide(line, PHONES[phone].width - 48, SIZES[size])).toEqual([]);
          screen.unmount();
        }
      }
      await opens({}, 'not_started', range(562, 570));
      expect(screen.queryByTestId('today-note')).toBeNull();
    });
  });
});
