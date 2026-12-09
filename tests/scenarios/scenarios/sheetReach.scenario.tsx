// Everything on a sheet can be reached, on an iPhone SE and at the largest text (BEHAVIOUR.md SHEET-3; Majd, Nov 29 2026:
// boards 10 and 13 of the redesign audit, "build"). Found by the audit's captures on an SE: Calculation under Done at the
// usual text (run 46258248538), and at the largest, Jump to's note alone in its sheet (run 46264912945). Layout tests
// can't measure, so these read the sheets' own structure, and estimate heights as the phone lays them out (jest/staticFit).
import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react-native';
import { PrayerSheet, type PrayerTab } from '../../../src/components/prayer/PrayerSheet';
import { PrayerAlertSheet } from '../../../src/components/prayer/PrayerAlertSheet';
import { JumpSheet } from '../../../src/components/home/JumpSheet';
import { PagesSheet } from '../../../src/components/revision/PagesSheet';
import { MemorizedPagePicker } from '../../../src/components/activity/MemorizedPagePicker';
import { ayahsOnPage } from '../../../src/lib/ayahKeys';
import { i18n, t } from '../../../src/i18n';
import { DEFAULT_PRAYER_PREFS, resetPrayerPrefsForTests } from '../../../src/lib/prayer/prefs';
import { find, heightOf, linesOf, type HostNode } from '../../../jest/staticFit';
import type { User, UserPage } from '../../../src/types';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteDark, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(true), isDark: true, palette: paletteDark }) };
});
jest.mock('../../../src/context/AppContext', () => ({ useApp: () => ({ user: { id: 'u1', fajrCalculationMethod: 'NorthAmerica' } }) }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted', canAskAgain: true })) }));
// Revisely Dev has the athan and its voice, the sheet's longest; the store app doesn't.
let mockAthan = false;
jest.mock('../../../src/lib/athan', () => {
  const real = jest.requireActual('../../../src/lib/athan');
  return { ...real, athanEnabled: () => mockAthan };
});
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => new Promise(() => undefined)),
  watchHeadingAsync: jest.fn(async () => ({ remove: jest.fn() })),
}));

// The Memorized picker's page isn't on the phone, and the phone is offline: its list (MEM-8).
jest.mock('../../../src/lib/pageCache', () => ({ ...jest.requireActual('../../../src/lib/pageCache'), getCachedPageUri: () => null, cachePage: async () => null }));
jest.mock('../../../src/lib/networkState', () => ({ ...jest.requireActual('../../../src/lib/networkState'), knownOffline: () => true }));
jest.mock('../../../src/components/memorization/RangePickerSheet', () => ({ RangePickerSheet: () => null }));
jest.mock('../../../src/components/reciteMemory/TakeRows', () => ({
  useQuranWordsWhen: () => jest.requireActual('../../../src/lib/recite/__fixtures__/quranWords').quranWords(),
}));

type ReactTestInstance = ReturnType<typeof screen.getByTestId>;

const SE = { width: 375, height: 667, scale: 2 };
const PRO_MAX = { width: 440, height: 956, scale: 3 };
/** iPhone's largest accessibility size, as React Native gives it. */
const LARGEST = 3.571;

let dims: jest.SpyInstance;
const onPhone = (phone: typeof SE, fontScale: number) => {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ ...phone, fontScale });
};
beforeEach(() => resetPrayerPrefsForTests({ ...DEFAULT_PRAYER_PREFS, place: { latitude: 41.88, longitude: -87.63 } }));
afterEach(() => {
  cleanup();
  mockAthan = false;
  dims?.mockRestore();
});

const flat = (style: unknown): Record<string, any> => StyleSheet.flatten(style as never) ?? {};
/** The views a node sits in, up to `testID`, itself first. */
function views(node: ReactTestInstance, testID: string): ReactTestInstance[] {
  const out: ReactTestInstance[] = [];
  let at: ReactTestInstance | null = node;
  while (at) {
    if (typeof at.type === 'string') out.push(at);
    if (typeof at.type === 'string' && at.props.testID === testID) return out;
    at = at.parent;
  }
  throw new Error(`not in ${testID}`);
}
/** How far a node's start is from the sheet's edge: the paddings and margins on the way. */
const inset = (node: ReactTestInstance, sheet: string) =>
  views(node, sheet).reduce((sum, v, i) => {
    const s = flat(v.props.style);
    const margin = s.marginStart ?? s.marginLeft ?? s.marginHorizontal ?? 0;
    const padding = i === 0 ? 0 : (s.paddingStart ?? s.paddingLeft ?? s.paddingHorizontal ?? 0);
    return sum + margin + padding;
  }, 0);
const inside = (node: ReactTestInstance, testID: string) => {
  try {
    return views(node, testID).length > 1;
  } catch {
    return false;
  }
};
/** Every view from `testID` up to the sheet gives way when the sheet is at its tallest. */
const givesWay = (testID: string, sheet: string) =>
  views(screen.getByTestId(testID), sheet)
    .slice(0, -1)
    .map((v) => flat(v.props.style).flexShrink);
/** What a sheet takes without the part that gives way, estimated at this phone's width and text. */
function fixedHeight(sheet: string, part: string, phone: typeof SE, fontScale: number): number {
  const find = (n: any, id: string): HostNode | null => {
    if (!n || typeof n === 'string') return null;
    if (Array.isArray(n)) return n.map((c) => find(c, id)).find(Boolean) ?? null;
    return n.props?.testID === id ? n : find(n.children ?? [], id);
  };
  const tree = find(screen.toJSON(), sheet)!;
  const giving = find(tree, part)!;
  return heightOf(tree, phone.width, fontScale) - heightOf(giving, phone.width - 32, fontScale);
}

async function prayer(tab: PrayerTab) {
  render(<PrayerSheet visible tab={tab} onTab={jest.fn()} onClose={jest.fn()} onOpenCalculation={jest.fn()} />);
  await act(async () => {});
}

describe('the prayer sheet (SHEET-3)', () => {
  it.each([
    ['an SE, usual text', SE, 1],
    ['an SE, the largest text', SE, LARGEST],
    ['a Pro Max, usual text', PRO_MAX, 1],
  ])('[SHEET-3] on %s: the tabs, the times and Calculation scroll, and Done stays under them', async (_name, phone, size) => {
    onPhone(phone, size);
    await prayer('times');
    for (const id of ['prayer-tabs', 'prayer-headline', 'prayer-row-fajr', 'prayer-row-isha', 'prayer-calculation']) {
      expect([id, inside(screen.getByTestId(id), 'prayer-scroll')]).toEqual([id, true]);
    }
    expect(inside(screen.getByTestId('prayer-done'), 'prayer-scroll')).toBe(false);
    expect(givesWay('prayer-scroll', 'prayer-sheet')).toEqual([1, 1]);
    // Where the board A3 has them: the tabs and Calculation 16 from the edge, a time's name 28.
    expect(inset(screen.getByTestId('prayer-tabs'), 'prayer-sheet')).toBe(16);
    const row = screen.getByTestId('prayer-row-sunrise');
    expect(inset(within(row).getByText('Sunrise'), 'prayer-sheet')).toBe(28);
    // The next prayer's band and Calculation's line end at the gutter, as the tabs do.
    expect(inset(row, 'prayer-sheet')).toBe(16);
    expect(inset(screen.getByTestId('prayer-calculation'), 'prayer-sheet')).toBe(16);
    expect(inset(screen.getByText('Calculation'), 'prayer-sheet')).toBe(16);
  });

  it('[SHEET-3] its Qibla scrolls above Done too', async () => {
    onPhone(SE, LARGEST);
    await prayer('qibla');
    expect(inside(screen.getByTestId('qibla-body'), 'prayer-scroll')).toBe(true);
    expect(inside(screen.getByTestId('prayer-done'), 'prayer-scroll')).toBe(false);
  });

  it('[SHEET-3] at the largest text Calculation says its method whole, under its name', async () => {
    onPhone(SE, LARGEST);
    await prayer('times');
    const value = screen.getByText(/ · Standard$/);
    expect(value.props.numberOfLines).toBeUndefined();
    expect(value.props.maxFontSizeMultiplier).toBe(1.4);
    // Settings' Calculation row's own limit: React Native measures the same words in the same style once, whatever their limits.
    expect(screen.getByText('Calculation').props.maxFontSizeMultiplier).toBe(1.6);
  });
});

const MEMORIZED: UserPage[] = Array.from({ length: 604 }, (_, i) => ({
  pageNumber: i + 1,
  status: 'memorized',
  dateMemorized: null,
  weaknessRating: 4,
  lastRevisedDate: null,
  totalRevisionCount: 0,
  skipCount: 0,
})) as UserPage[];
const user = { id: 'u1', createdAt: '2026-01-01T12:00:00Z', dailyPageCapacity: 20, scheduleMode: 'pages', dailyJuzCount: 1, customPlan: null, savedPlans: [], scheduleAnchorDate: '2026-11-01T12:00:00' } as unknown as User;

describe('Jump to (SHEET-3)', () => {
  it.each([
    ['an SE', SE],
    ['a Pro Max', PRO_MAX],
  ])('[SHEET-3] on %s at the largest text: the tabs, at least two rows and the button fit under its note', async (_name, phone) => {
    onPhone(phone, LARGEST);
    render(<JumpSheet visible onClose={jest.fn()} user={user} memorized={MEMORIZED} revisionDate={new Date(2026, 10, 3)} onJump={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByText(/Today starts here/).props.maxFontSizeMultiplier).toBe(1.4);
    // The list gives way, the button doesn't scroll away with it.
    expect(givesWay('jump-juz-list', 'jump-sheet')).toEqual([1, 1, 1]);
    expect(inside(screen.getByTestId('jump-go'), 'jump-juz-list')).toBe(false);
    // A row at this size is about 72 points (its name and its surahs at 1.4).
    expect(fixedHeight('jump-sheet', 'jump-juz-list', phone, LARGEST) + 2 * 72).toBeLessThanOrEqual(phone.height * 0.9);
  });

  it('[SHEET-3] its Page tab keeps the wheel and the button on an SE at the largest text', async () => {
    onPhone(SE, LARGEST);
    render(<JumpSheet visible onClose={jest.fn()} user={user} memorized={MEMORIZED} revisionDate={new Date(2026, 10, 3)} onJump={jest.fn()} />);
    await act(async () => {});
    fireEvent.press(screen.getByTestId('pill-page'));
    expect(givesWay('jump-pages', 'jump-sheet')).toEqual([1, 1, 1]);
    expect(screen.getByTestId('jump-pages').props.scrollEnabled).toBe(true);
    expect(inside(screen.getByTestId('jump-go'), 'jump-pages')).toBe(false);
    // The wheel is 200 points.
    expect(fixedHeight('jump-sheet', 'jump-pages', SE, LARGEST) + 200).toBeLessThanOrEqual(SE.height * 0.9);
  });
});

describe('a prayer’s reminder sheet (SHEET-3)', () => {
  it.each([
    ['an SE, usual text', SE, 1],
    ['an SE, the largest text', SE, LARGEST],
    ['a Pro Max, the largest text', PRO_MAX, LARGEST],
  ])('[SHEET-3] on %s: every choice scrolls, to Silent and the athan’s voice, and Done stays under them', async (_name, phone, size) => {
    mockAthan = true;
    resetPrayerPrefsForTests({
      ...DEFAULT_PRAYER_PREFS,
      alerts: { ...DEFAULT_PRAYER_PREFS.alerts, fajr: { ...DEFAULT_PRAYER_PREFS.alerts.fajr, sound: 'athan' } },
    });
    onPhone(phone, size);
    render(<PrayerAlertSheet prayer="fajr" onClose={jest.fn()} onVoice={jest.fn()} />);
    await act(async () => {});
    const scrolls = (id: string) => views(screen.getByTestId(id), 'prayer-alert-sheet').some((v) => String(v.type) === 'RCTScrollView');
    for (const id of ['prayer-before-0', 'prayer-sound-standard', 'prayer-sound-athan', 'prayer-sound-silent', 'prayer-athan-voice']) {
      expect([id, scrolls(id)]).toEqual([id, true]);
    }
    expect(scrolls('prayer-alert-done')).toBe(false);
    // Why it has to scroll: at the largest text its choices are taller than an SE. Capped at 1.4 as every menu's rows are (Dec 9
    // 2026), a Pro Max has room for them whole.
    const sheet = find(screen.toJSON() as HostNode, 'prayer-alert-sheet')!;
    if (size === LARGEST && phone === SE) expect(heightOf(sheet, phone.width, size)).toBeGreaterThan(phone.height);
    if (size === LARGEST && phone === PRO_MAX) expect(heightOf(sheet, phone.width, size)).toBeLessThanOrEqual(phone.height * 0.9);
  });
});

describe('a session’s Pages sheet (SHEET-3)', () => {
  const pages = Array.from({ length: 10 }, (_, i) => 591 + i);
  const open = async (phone: typeof SE, size: number, done: number[] = []) => {
    onPhone(phone, size);
    const no = jest.fn();
    render(
      <PagesSheet visible onClose={no} pages={pages} done={new Set(done)} current={591} onJump={no} onToggle={no} onMarkAll={no} onUnmarkAll={no} />,
    );
    await act(async () => {});
  };
  const summary = () => flat(screen.getByTestId('session-pages-summary').props.style);

  it.each([
    ['an SE', SE, []],
    ['an SE, all revised', SE, pages],
    ['a Pro Max', PRO_MAX, []],
  ])('[SHEET-3] on %s at the largest text: the count has lines of its own over Mark all revised, and no word breaks', async (_name, phone, done) => {
    await open(phone, LARGEST, done);
    expect(summary().flexDirection).toBe('column');
    const count = screen.getByTestId('session-pages-count');
    const action = screen.getByText(done.length ? 'Unmark all' : 'Mark all revised');
    for (const text of [count, action]) expect(text.props.maxFontSizeMultiplier).toBe(1.4);
    const words = [count.props.children, action.props.children].join(' ').split(' ');
    const size = flat(count.props.style).fontSize * 1.4;
    for (const w of words) expect([w, linesOf(w, phone.width - 32, size, '600')]).toEqual([w, 1]);
  });

  it.each([
    ['an SE', SE],
    ['a Pro Max', PRO_MAX],
  ])('[SHEET-3] on %s at the largest text at least two pages show between its head and Rate and Help', async (_name, phone) => {
    onPhone(phone, LARGEST);
    const no = jest.fn();
    render(
      <PagesSheet visible onClose={no} pages={pages} done={new Set()} current={591} onJump={no} onToggle={no} onMarkAll={no} onUnmarkAll={no} onRate={no} onHelp={no} />,
    );
    await act(async () => {});
    const room = phone.height * 0.9 - fixedHeight('session-pages-sheet', 'session-pages-list', phone, LARGEST);
    // The page on screen and the next, at this size (its pill under its number). The estimate squeezes the count as a phone
    // does: before this, a letter a line on an SE, it took the whole sheet.
    const row = (id: string) => heightOf(find(screen.toJSON() as HostNode, id)!, phone.width - 32, LARGEST);
    expect(room).toBeGreaterThanOrEqual(row('session-pages-here') + row('session-pages-row-592'));
    expect(givesWay('session-pages-list', 'session-pages-sheet')).toEqual([1, 1]);
  });

  it('[SHEET-3] at the usual text they stay on one line, the count first', async () => {
    await open(SE, 1);
    expect(summary().flexDirection).toBe('row');
  });

  it.each([
    [1.35, 'row'],
    [1.36, 'column'],
  ])('[SHEET-3] at %s times the usual text it is a %s: the split starts just above 1.35, as a row’s value does', async (size, direction) => {
    await open(SE, size);
    expect(summary().flexDirection).toBe(direction);
  });
});

// On an SE at the largest text (the pictures of Nov 30 2026, both languages) the picker's note that the page isn't downloaded had
// no cap and took the whole list, and the bar at its foot was cut: its room was worked out for a header of a usual text's height.
describe('the Memorized picker (SHEET-3)', () => {
  const PAGE = 563;
  afterEach(() => i18n.changeLanguage('en'));
  const tree = (id: string) => find(screen.toJSON() as HostNode, id)!;
  const kids = (id: string) => (tree(id).children ?? []).filter((c): c is HostNode => typeof c !== 'string');

  async function open(chosen = 0) {
    const ayahs = new Set(ayahsOnPage(PAGE).slice(0, chosen));
    render(
      <MemorizedPagePicker
        visible
        onClose={jest.fn()}
        onDone={jest.fn()}
        pick={null}
        openPage={PAGE}
        memorized={new Set()}
        leftOff={null}
        held={null}
        only={null}
        entry={{ ayahs, onDone: jest.fn() }}
      />,
    );
    await act(async () => {});
    // The area is laid out, and the page turns out not to be there.
    await act(async () => fireEvent(screen.getByTestId('memorized-picker-area'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 343, height: 260 } } }));
    await act(async () => {});
    expect(screen.getByTestId('memorized-picker-note')).toBeTruthy();
  }

  it.each([
    ['en', 0],
    ['en', 8],
    ['ar', 0],
    ['ar', 8],
  ])('[SHEET-3] on an SE at the largest text, in %s with %i ayahs chosen: the bar clears the foot, and the list keeps its room', async (language, chosen) => {
    await i18n.changeLanguage(language);
    onPhone(SE, LARGEST);
    await open(chosen);
    // The sheet's tallest; its header, at this text, is taller than the room the picker keeps for one…
    const most = SE.height * 0.9;
    const header = fixedHeight('memorized-picker', 'memorized-picker-body', SE, LARGEST);
    const asked = flat(screen.getByTestId('memorized-picker-body').props.style).height as number;
    if (language === 'en') expect(header + asked).toBeGreaterThan(most);
    // …so what is under it gives way, all the way up, and ends at the sheet's foot.
    expect(givesWay('memorized-picker-body', 'memorized-picker')).toEqual([1, 1]);
    const body = Math.min(asked, most - header);
    const [, nav, bar] = kids('memorized-picker-body');
    const width = SE.width - 32;
    const list = body - 6 - heightOf(nav, width, LARGEST) - heightOf(bar, width, LARGEST);
    // The note is chrome: at most three lines of it, and two ayahs or more under it.
    const note = heightOf(noteOf(), width, LARGEST);
    expect(note).toBeLessThanOrEqual(3 * 18 * 1.3 + 16);
    expect(list - note).toBeGreaterThanOrEqual(2 * 46);
    expect(screen.getByTestId('memorized-picker-note').props.maxFontSizeMultiplier).toBe(1.3);
    expect(screen.getByTestId('memorized-picker-note')).toHaveTextContent(t('activity.pick.notDownloaded'));
  });

  /** The note's row (its icon and its words), as drawn. */
  function noteOf(): HostNode {
    const holder = (n: HostNode): HostNode | null => {
      const under = (n.children ?? []).filter((c): c is HostNode => typeof c !== 'string');
      if (under.some((c) => c.props?.testID === 'memorized-picker-note')) return n;
      for (const c of under) {
        const found = holder(c);
        if (found) return found;
      }
      return null;
    };
    return holder(tree('memorized-picker-list'))!;
  }

  it('[SHEET-3] at the usual text nothing gives way: the page keeps the size it had', async () => {
    onPhone(SE, 1);
    await open();
    const header = fixedHeight('memorized-picker', 'memorized-picker-body', SE, 1);
    const asked = flat(screen.getByTestId('memorized-picker-body').props.style).height as number;
    expect(header + asked).toBeLessThanOrEqual(SE.height * 0.9);
  });
});
