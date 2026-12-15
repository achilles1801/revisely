// Memorizing on Home's ring (BEHAVIOUR.md HOME-11, Revisely Dev): the inner ring in each state, what is under it and in what
// order, and its words on an SE and a Pro Max at the usual and the largest text, in English and Arabic, with nothing, one, a few
// and many marked. Widths by jest/staticFit: an estimate, never a device's layout.
import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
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
import { todayLines, type TodayStatus } from '../../../../lib/todayLines';
import { amiriRoom, arabicFullV2 } from '../../../../theme/v2';
import { allOf, find, flatStyle, heightOf, lineWidth, tooWide, type HostNode } from '../../../../../jest/staticFit';
import { INNER_INSET, INNER_STROKE } from '../../../memorizing/HomeMemorizing';
import { RING_SIZE, TodayRing } from '../TodayRing';
import { storeAppBefore105 } from '../../../../lib/release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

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

beforeEach(() => AsyncStorage.setItem('@revisely_theme_v2', 'light'));
afterEach(async () => {
  await i18n.changeLanguage('en');
  jest.restoreAllMocks();
});

/** The ring's words in Arabic as CoreText draws them at 12 pt (Nov 30 2026): the estimate, 0.6 em a letter, is far wider. */
const ARABIC_AT_12: Record<string, number> = { 'صفحة اليوم': 55.7, 'من ٦٠٤ صفحات': 74.3, '٦٠٤ صفحات': 56.8, 'صفحات اليوم': 63.9 };
const ringWidth = (words: string, size: number, weight?: string) => (ARABIC_AT_12[words] ? (ARABIC_AT_12[words] * size) / 12 : lineWidth(words, size, weight));

describe('[HOME-11] without a goal', () => {
  it('Home’s ring is drawn exactly as it was, whatever else is passed', async () => {
    const without = JSON.stringify((await ring({ onMemorize: undefined, onTimeline: undefined })).tree);
    screen.unmount();
    expect(JSON.stringify((await ring({ memorizing: null })).tree)).toBe(without);
    expect(without).not.toMatch(/inner|memorizing|today-buttons|today-timeline/);
  });
});

describe('[HOME-11] with a goal', () => {
  it('the place, today, Memorize beside the revision’s button, Timeline; the revision’s own lines and button as they were', async () => {
    const { props } = await ring({ memorizing: mem('zero') });
    expect(ids()).toEqual(['today-ring', 'today-summary', 'memorizing-lines', 'today-buttons', 'today-cta', 'today-memorize', 'today-timeline', 'memorizing-hadith']);
    expect(screen.getByTestId('today-title', HIDDEN)).toBeTruthy();
    fireEvent.press(screen.getByTestId('today-memorize'));
    expect(props.onMemorize).toHaveBeenCalledWith(576);
    fireEvent.press(screen.getByTestId('today-timeline'));
    expect(props.onTimeline).toHaveBeenCalledTimes(1);
    expect(props.onPrimary).not.toHaveBeenCalled();
    expect(props.onJump).not.toHaveBeenCalled();
  });

  it('the body adds nothing under what is last; without memorizing it keeps its room', async () => {
    const body = (tree: HostNode) => flatStyle(find(tree, 'today-ring-body')!.props.style).paddingBottom;
    expect(body((await ring({ memorizing: mem('zero') })).tree)).toBe(0);
    screen.unmount();
    expect(body((await ring({ memorizing: null })).tree)).toBe(20);
    screen.unmount();
    expect(body((await ring({ memorizing: mem('zero'), onTimeline: undefined })).tree)).toBe(20);
  });

  it('with no revision button (a rest day with nothing next), Memorize stands alone', async () => {
    await ring({ memorizing: mem('zero'), lines: { ...todayLines('not_started', range(562, 581), new Set(), 0, 0, undefined, 0), cta: null } as never });
    expect(ids()).not.toContain('today-cta');
    expect(ids()).toContain('today-memorize');
  });

  it.each([['zero', 'today-inner-track'], ['one', 'today-inner-arc'], ['many', 'today-inner-arc'], ['rest', 'today-inner-rest'], ['onBreak', 'today-inner-rest'], ['worked', 'today-inner-line'], ['workedMinutes', 'today-inner-line']] as const)('%s: %s', async (state, id) => {
    await ring({ memorizing: mem(state) });
    expect(screen.getByTestId(id, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId('today-ring-track', HIDDEN)).toBeTruthy();
  });

  it('worked on is a thin line where a mark is the whole stroke, and goes as far as its minutes', async () => {
    const r = RING_SIZE / 2 - INNER_INSET;
    const whole = 2 * Math.PI * r;
    await ring({ memorizing: mem('worked') });
    const line = screen.getByTestId('today-inner-line', HIDDEN).props;
    // react-native-svg's numbers: 0 is a butt end.
    expect([Number(line.strokeWidth), line.strokeLinecap]).toEqual([2.6, 0]);
    const drawn = (p: { strokeDasharray: unknown }) => Number([p.strokeDasharray].flat()[0]);
    expect(drawn(line)).toBeCloseTo(whole, 1);
    screen.unmount();
    await ring({ memorizing: mem('workedMinutes') });
    expect(drawn(screen.getByTestId('today-inner-line', HIDDEN).props)).toBeCloseTo((whole * 464) / 480, 1);
    screen.unmount();
    await ring({ memorizing: mem('over') });
    expect(Number(screen.getByTestId('today-inner-arc', HIDDEN).props.strokeWidth)).toBe(INNER_STROKE);
    expect(screen.queryByTestId('today-inner-line', HIDDEN)).toBeNull();
  });

  it('the ring stays a picture: VoiceOver reads the lines, and the button says where it goes', async () => {
    await ring({ memorizing: mem('zero', ayahsOnPage(378)[0]) });
    const hidden = screen.getByTestId('today-ring', HIDDEN);
    expect(hidden.props.accessibilityElementsHidden).toBe(true);
    expect(screen.getByTestId('memorizing-lines').props.accessibilityLabel).toMatch(/^Memorizing: An.Naml, 2nd page\. Half a page today$/);
    expect(screen.getByTestId('today-memorize').props.accessibilityLabel).toMatch(/^Memorize, Memorizing: An.Naml/);
  });

  it('what is inside the rings stays inside the inner one, for any count of pages', async () => {
    const radius = RING_SIZE / 2 - INNER_INSET - INNER_STROKE / 2;
    for (const lang of ['en', 'ar']) {
      await i18n.changeLanguage(lang);
      for (const [status, pages, done] of [['not_started', range(1, 1), []], ['not_started', range(1, 604), []], ['partial', range(1, 604), range(1, 300)], ['completed', range(1, 604), range(1, 604)]] as const) {
        const { tree } = await ring({ memorizing: mem('one') }, status as TodayStatus, [...pages], [...done]);
        const inside = find(tree, 'today-ring')!;
        const texts = allOf(inside, 'Text').filter((n) => !String(n.props.testID).startsWith('icon-'));
        const heights = texts.map((n) => flatStyle(n.props.style).lineHeight as number);
        // Two lines, the pair centred: the lower one's lower edge is half of both from the middle.
        const low = heights.reduce((a, b) => a + b, 0) / 2;
        for (const n of texts) {
          const st = flatStyle(n.props.style);
          const words = (n.children ?? []).join('');
          expect({ words, fits: ringWidth(words, st.fontSize, st.fontWeight) <= 2 * Math.sqrt(radius ** 2 - Math.min(radius, low) ** 2) }).toEqual({ words, fits: true });
        }
        screen.unmount();
      }
    }
  });
});

describe.each(Object.keys(PHONES) as (keyof typeof PHONES)[])('[HOME-11] on an %s', (phone) => {
  describe.each(['en', 'ar'] as const)('in %s', (lang) => {
    it.each(Object.keys(STATES).flatMap((s) => (Object.keys(SIZES) as (keyof typeof SIZES)[]).map((z) => [s, z] as const)))('%s, at the %s text: no word wider than its line, nothing cut to one, 44 pt to tap', async (state, size) => {
      await i18n.changeLanguage(lang);
      const { width } = PHONES[phone];
      jest.spyOn(Dimensions, 'get').mockReturnValue({ ...PHONES[phone], scale: 3, fontScale: SIZES[size] });
      const { tree } = await ring({ memorizing: mem(state) }, 'partial', range(562, 581), [562]);
      const room = width - 48;
      const lines = find(tree, 'memorizing-lines')!;
      expect(tooWide(lines, room, SIZES[size])).toEqual([]);
      for (const n of allOf(lines, 'Text').filter((x) => String(x.props.testID).startsWith('memorizing-'))) {
        expect(n.props.numberOfLines ?? null).toBe(n.props.testID === 'memorizing-words' ? n.props.numberOfLines ?? null : null);
        expect(n.props.adjustsFontSizeToFit).toBeFalsy();
      }
      // Each button is whole on a line of its own at worst; the row wraps when two don't fit.
      expect(flatStyle(find(tree, 'today-buttons')!.props.style).flexWrap).toBe('wrap');
      for (const id of ['today-cta', 'today-memorize']) {
        const b = find(tree, id)!;
        const text = allOf(b, 'Text').find((n) => !String(n.props.testID).startsWith('icon-'))!;
        const st = flatStyle(text.props.style);
        expect(lineWidth((text.children ?? []).join(''), st.fontSize * Math.min(SIZES[size], text.props.maxFontSizeMultiplier ?? 9), st.fontWeight) + 2 * flatStyle(b.props.style).paddingHorizontal).toBeLessThanOrEqual(room);
        expect(flatStyle(b.props.style).minHeight).toBeGreaterThanOrEqual(44);
      }
      expect(heightOf(find(tree, 'today-timeline')!, room, SIZES[size])).toBeGreaterThanOrEqual(44);
    });
  });
});

/** The hadith as Majd gave it, letter for letter (HOME-14): copied here by itself, so a change of the app's words fails. */
const HADITH = {
  en: ['The acts most pleasing to Allah are those which are done continuously, even if they are small.', 'Sahih Muslim 783'],
  ar: ['أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ تَعَالَى أَدْوَمُهَا وَإِنْ قَلَّ', 'صحيح مسلم ٧٨٣'],
} as const;
/** How far its Arabic's ink reaches in Amiri, above and below the baseline in font sizes (CoreText, Dec 1 2026). */
const HADITH_INK = { above: 1.287, below: 0.727 };
const said = (n: HostNode): string => (n.children ?? []).map((c) => (typeof c === 'string' ? c : said(c))).join('');

describe('[HOME-14] the hadith under the ring', () => {
  it.each(['en', 'ar'] as const)('in %s: its words and its reference, exactly, and nothing else; VoiceOver reads both as one, in their language', async (lang) => {
    await i18n.changeLanguage(lang);
    const { tree } = await ring({ memorizing: mem('zero') });
    const hadith = find(tree, 'memorizing-hadith')!;
    expect(allOf(hadith, 'Text').map(said)).toEqual([...HADITH[lang]]);
    expect(hadith.props).toMatchObject({ accessible: true, accessibilityLanguage: lang, accessibilityLabel: HADITH[lang].join('\n') });
    // It is no button, and nothing in it is one.
    expect(JSON.stringify(hadith)).not.toMatch(/accessibilityRole|onClick|onResponder/);
  });

  it('it is last, under the quiet lines too; without memorizing it isn’t there', async () => {
    await ring({ memorizing: mem('zero'), catchUp: { title: '3 pages from yesterday', label: '3 pages from yesterday' } });
    expect(ids().slice(-3)).toEqual(['today-timeline', 'today-carry-over', 'memorizing-hadith']);
    screen.unmount();
    await ring({ memorizing: mem('zero'), ahead: { lead: 'Tomorrow', first: 582 }, onAhead: jest.fn() }, 'completed', range(562, 581), range(562, 581));
    expect(ids().slice(-2)).toEqual(['today-ahead', 'memorizing-hadith']);
    screen.unmount();
    await ring({ memorizing: null });
    expect(ids()).not.toContain('memorizing-hadith');
  });

  it.each(Object.keys(STATES))('%s: it stays, the same', async (state) => {
    const { tree } = await ring({ memorizing: mem(state) });
    expect(allOf(find(tree, 'memorizing-hadith')!, 'Text').map(said)).toEqual([...HADITH.en]);
  });

  it('the Arabic is in Arabic’s own font, on a line that holds every mark of it, right to left and as it is written', async () => {
    await i18n.changeLanguage('ar');
    const { tree } = await ring({ memorizing: mem('zero') });
    const words = find(tree, 'memorizing-hadith-words')!;
    const st = flatStyle(words.props.style);
    expect(st).toMatchObject({ ...arabicFullV2(16), writingDirection: 'rtl', textAlign: 'center' });
    for (const scale of [0.8, 1, 2, 3.12, 3.571]) {
      const room = amiriRoom(st.fontSize * scale, st.lineHeight * scale);
      expect(room.above).toBeGreaterThanOrEqual(HADITH_INK.above * st.fontSize * scale);
      expect(room.below).toBeGreaterThanOrEqual(HADITH_INK.below * st.fontSize * scale);
    }
    expect(words.props.accessibilityLanguage).toBe('ar');
  });

  // An SE with its display zoomed is 320 pt wide.
  const WIDE = { ...PHONES, 'SE, zoomed': { width: 320, height: 568 } };
  describe.each(Object.keys(WIDE) as (keyof typeof WIDE)[])('on an %s', (phone) => {
    // 3.571: the largest text as React Native gives it.
    it.each((['en', 'ar'] as const).flatMap((lang) => [0.8, 1, 1.35, 2, 3.12, 3.571].map((scale) => [lang, scale] as const)))('in %s, text ×%s: whole, never cut, shrunk or held to a size, no word wider than its line', async (lang, scale) => {
      await i18n.changeLanguage(lang);
      const { width } = WIDE[phone];
      jest.spyOn(Dimensions, 'get').mockReturnValue({ ...WIDE[phone], scale: 3, fontScale: scale });
      const { tree } = await ring({ memorizing: mem('zero') });
      const hadith = find(tree, 'memorizing-hadith')!;
      const texts = allOf(hadith, 'Text');
      expect(texts).toHaveLength(2);
      for (const n of texts) {
        for (const cut of ['numberOfLines', 'adjustsFontSizeToFit', 'minimumFontScale', 'ellipsizeMode', 'maxFontSizeMultiplier']) expect([cut, n.props[cut] ?? null]).toEqual([cut, null]);
        expect(n.props.allowFontScaling).not.toBe(false);
      }
      // Nothing it is in, up to the ring's body, has a height of its own or cuts what passes it.
      for (const n of [find(tree, 'today-thread')!, find(tree, 'today-post')!, find(tree, 'today-ring-body')!, hadith, ...texts]) {
        const st = flatStyle(n.props.style);
        expect([st.height, st.maxHeight, st.overflow, st.opacity]).toEqual([undefined, undefined, undefined, undefined]);
      }
      // Today's ayah's column, clear of Revo's button (48 pt and its 16 pt margin) at the usual sizes; nearly the whole width past them.
      const side = scale <= 1.35 ? 72 : 14;
      expect(flatStyle(hadith.props.style).marginHorizontal).toBe(side - 24);
      if (scale <= 1.35) expect(side).toBeGreaterThan(48 + 16);
      // Its own margins are taken off the body's inside (24 pt a side).
      expect(tooWide(hadith, width - 48, scale)).toEqual([]);
      // Room for the words and the reference at that size, whatever it is.
      expect(heightOf(hadith, width - 48, scale)).toBeGreaterThan(36 * scale);
    });
  });
});
