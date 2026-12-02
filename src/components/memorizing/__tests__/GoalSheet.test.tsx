// The memorizing goal's sheet (MEM-17): what it opens on, what it saves, and its words on an SE and a Pro Max, at the usual and
// the largest text, in English and Arabic (jest/staticFit: an estimate, never a device's layout).
import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <Text testID={`icon-${name}`}>{name}</Text> };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

import { DesignProvider } from '../../../design/DesignContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import { i18n } from '../../../i18n';
import { allOf, find, flatStyle, heightOf, lineWidth, tooWide, type HostNode } from '../../../../jest/staticFit';
import { GoalSheet } from '../GoalSheet';
import { ACCENTS, paletteV2 } from '../../../theme/v2';
import type { MemorizingGoal, Weekday } from '../../../lib/memorizing/goal';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const PHONES = { SE: { width: 375, height: 667 }, 'Pro Max': { width: 440, height: 956 } } as const;
/** The largest accessibility text size, and the default. */
const SIZES = { largest: 3.12, usual: 1 } as const;

const onSave = jest.fn<void, [MemorizingGoal, Weekday[]]>();
const onClose = jest.fn();

let mockOpens = false;
jest.mock('../../../lib/release/ringOpens', () => ({ ...jest.requireActual('../../../lib/release/ringOpens'), ringOpensEnabled: () => mockOpens }));

async function open(phone: keyof typeof PHONES, fontScale: number, goal: MemorizingGoal | null = null, rest: Weekday[] = []) {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ ...PHONES[phone], scale: 3, fontScale });
  const ui = (visible: boolean) => (
    <DesignProvider initial={{}}>
      <ThemeProvider>
        <GoalSheet visible={visible} onClose={onClose} goal={goal} rest={rest} onSave={onSave} />
      </ThemeProvider>
    </DesignProvider>
  );
  const r = render(ui(true));
  await act(async () => {});
  return {
    reopen: async () => {
      for (const visible of [false, true]) await act(async () => void r.rerender(ui(visible)));
    },
  };
}

const checked = (id: string) => screen.getByTestId(id).props.accessibilityState?.checked;
const press = (id: string) => act(async () => void fireEvent.press(screen.getByTestId(id)));

beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await i18n.changeLanguage('en');
  jest.restoreAllMocks();
});

describe('[MEM-17] the goal sheet', () => {
  it('with no goal, opens on half a page every day, and saves exactly that', async () => {
    await open('SE', 1);
    expect(checked('goal-pages-0.5')).toBe(true);
    for (let d = 0; d < 7; d++) expect(checked(`goal-day-${d}`)).toBe(true);
    await press('goal-save');
    expect(onSave.mock.calls).toEqual([[{ kind: 'pages', n: 0.5 }, []]]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('opens on the goal kept: a time, with its days off', async () => {
    await open('SE', 1, { kind: 'minutes', n: 10 }, [5]);
    expect(screen.getByTestId('goal-kind-time').props.accessibilityState.selected).toBe(true);
    expect(checked('goal-minutes-10')).toBe(true);
    expect([checked('goal-day-4'), checked('goal-day-5'), checked('goal-day-6')]).toEqual([true, false, true]);
    expect(screen.getByTestId('goal-day-5').props.accessibilityLabel).toBe('Friday, a day off');
    expect(screen.getByTestId('goal-day-4').props.accessibilityLabel).toBe('Thursday');
  });

  it('a goal that isn’t one of the choices is kept when only the days change', async () => {
    await open('SE', 1, { kind: 'pages', n: 3 });
    for (const id of ['goal-ayahs-3', 'goal-pages-0.5', 'goal-pages-1', 'goal-pages-2']) expect(checked(id)).toBe(false);
    await press('goal-day-5');
    await press('goal-save');
    expect(onSave.mock.calls).toEqual([[{ kind: 'pages', n: 3 }, [5]]]);
  });

  it('going to Time and back keeps the amount; Save saves the tab that shows', async () => {
    await open('SE', 1);
    await press('goal-pages-2');
    await press('goal-kind-time');
    expect(checked('goal-minutes-20')).toBe(true);
    await press('goal-kind-amount');
    expect(checked('goal-pages-2')).toBe(true);
    await press('goal-kind-time');
    await press('goal-minutes-30');
    await press('goal-save');
    expect(onSave.mock.calls).toEqual([[{ kind: 'minutes', n: 30 }, []]]);
  });

  it('offers amounts and times; a goal in minutes opens on Time', async () => {
    await open('SE', 1);
    expect(screen.getByTestId('goal-kind')).toBeTruthy();
    expect(checked('goal-pages-0.5')).toBe(true);
    screen.unmount();
    await open('SE', 1, { kind: 'minutes', n: 20 });
    expect(checked('goal-minutes-20')).toBe(true);
  });

  it('a day on is solid, as the amount chosen is; a day off is outlined, as an amount not chosen', async () => {
    await open('SE', 1, null, [5]);
    const circle = (d: number) => flatStyle((screen.getByTestId(`goal-day-${d}`) as any).findAll((n: any) => n.type === 'View' && flatStyle(n.props.style).borderRadius === 19)[0].props.style);
    const letter = (d: number) => flatStyle((screen.getByTestId(`goal-day-${d}`) as any).findAll((n: any) => n.type === 'Text')[0].props.style).color;
    const chip = (id: string) => flatStyle(screen.getByTestId(id).props.style);
    expect([circle(4).backgroundColor, circle(4).borderWidth]).toEqual([chip('goal-pages-0.5').backgroundColor, undefined]);
    expect([circle(5).backgroundColor, circle(5).borderColor]).toEqual([undefined, chip('goal-pages-1').borderColor]);
    expect(letter(4)).not.toBe(letter(5));
    await press('goal-day-5');
    expect(circle(5).backgroundColor).toBe(circle(4).backgroundColor);
  });

  it.each(ACCENTS.flatMap((a) => [[a, false], [a, true]] as const))('%s (dark: %s): a day on stands out from the sheet at 3:1, and the letters of days on and off read at 4.5:1', (accent, dark) => {
    const p = paletteV2(dark, accent);
    expect(contrast(p.primary, p.sheet)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.onPrimary, p.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.text, p.sheet)).toBeGreaterThanOrEqual(4.5);
    // On against off: the fill against what an outlined day shows, the sheet itself.
    expect(contrast(p.primary, p.sheet)).toBeGreaterThan(2 * contrast(p.accentSubtle, p.sheet));
  });

  it('the last day left can’t be taken off', async () => {
    await open('SE', 1, { kind: 'pages', n: 1 }, [0, 1, 2, 3, 4, 5]);
    await press('goal-day-6');
    expect(checked('goal-day-6')).toBe(true);
    await press('goal-save');
    expect(onSave.mock.calls[0][1]).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('closed without Save, it opens again on what is kept', async () => {
    const r = await open('SE', 1, { kind: 'pages', n: 1 }, []);
    await press('goal-pages-2');
    await press('goal-day-5');
    await r.reopen();
    expect(checked('goal-pages-1')).toBe(true);
    expect(checked('goal-day-5')).toBe(true);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe.each(Object.keys(PHONES) as (keyof typeof PHONES)[])('[MEM-17] its words on an %s', (phone) => {
  describe.each(['en', 'ar'] as const)('in %s', (lang) => {
    it.each((Object.keys(SIZES) as (keyof typeof SIZES)[]).flatMap((s) => [[s, 'amount'], [s, 'time']] as const))('at the %s text, %s: no choice is cut, no row too wide', async (size, kind) => {
      await i18n.changeLanguage(lang);
      const scale = SIZES[size];
      await open(phone, scale, kind === 'time' ? { kind: 'minutes', n: 20 } : null, [5]);
      const { width, height } = PHONES[phone];
      const sheet = find(screen.toJSON() as unknown as HostNode, 'goal-sheet')!;
      const root = screen.toJSON() as unknown as HostNode;
      const chips = allOf(root, 'View').filter((n) => /^goal-(ayahs|pages|minutes)-/.test(n.props.testID ?? ''));
      expect(chips).toHaveLength(4);
      // Each chip's share of its row, less its padding: its words on one line.
      const holders = allOf(root, 'View').filter((n) => (n.children ?? []).some((c) => typeof c !== 'string' && /^goal-(ayahs|pages|minutes)-/.test(c.props.testID ?? '')));
      const perRow = chips.length / holders.length;
      expect([2, 4]).toContain(perRow);
      const share = (width - 32 - 8 * (perRow - 1)) / perRow - 12;
      for (const chip of chips) {
        const text = allOf(chip, 'Text')[0];
        const st = flatStyle(text.props.style);
        expect(lineWidth((text.children ?? []).join(''), st.fontSize * Math.min(scale, 1.4), st.fontWeight)).toBeLessThanOrEqual(share);
        expect(flatStyle(chip.props.style).minHeight).toBeGreaterThanOrEqual(44);
      }
      for (const day of allOf(root, 'View').filter((n) => /^goal-day-/.test(n.props.testID ?? ''))) {
        expect(flatStyle(day.props.style).minHeight).toBeGreaterThanOrEqual(44);
      }
      expect(tooWide(sheet, width, scale)).toEqual([]);
      // At the usual text the whole sheet is on screen at once (a sheet is at most 90% of it); larger, it scrolls above Save.
      if (size === 'usual') expect(heightOf(sheet, width, scale)).toBeLessThanOrEqual(height * 0.9);
    });
  });
});

it('[HOME-15] [HOME-14] the hadith is under the goal’s days where the ring is the button (Revisely Dev), and not where it is a picture', async () => {
  mockOpens = true;
  await open('Pro Max', 1);
  expect(screen.getByTestId('memorizing-hadith')).toBeTruthy();
  screen.unmount();
  mockOpens = false;
  await open('Pro Max', 1);
  expect(screen.queryByTestId('memorizing-hadith')).toBeNull();
});
