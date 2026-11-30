// "Set a memorizing goal" under Home's ring (HOME-12): where it is, what each part does, and its words on an SE and a Pro Max at the
// usual and the largest text, in English and Arabic. Widths by jest/staticFit: an estimate, never a device's layout.
import React from 'react';
import { Dimensions } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => {
  const { Text } = jest.requireActual('react-native');
  return { Ionicons: ({ name, testID }: { name: string; testID?: string }) => <Text testID={testID ?? `icon-${name}`}>{name}</Text> };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ user: null }) }));

import { DesignProvider } from '../../../design/DesignContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import { i18n, t } from '../../../i18n';
import { todayLines, type TodayStatus } from '../../../lib/todayLines';
import { allOf, find, flatStyle, heightOf, linesOf, lineWidth, tooWide, type HostNode } from '../../../../jest/staticFit';
import { TodayRing } from '../../home/feed/TodayRing';
import { SetGoalLine } from '../useHomeGoal';

const PHONES = { SE: { width: 375, height: 667 }, 'Pro Max': { width: 440, height: 956 } } as const;
const SIZES = { usual: 1, largest: 3.12 } as const;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const onSet = jest.fn();
const onDismiss = jest.fn();

async function ring(goalLine: React.ReactNode, over: Partial<React.ComponentProps<typeof TodayRing>> = {}, status: TodayStatus = 'not_started') {
  const none = new Set<number>();
  const r = render(
    <DesignProvider initial={{}}>
      <ThemeProvider>
        <TodayRing
          name="Maryam"
          initial="M"
          status={status}
          done={none}
          streak={12}
          onPrimary={jest.fn()}
          onJump={jest.fn()}
          catchUp={null}
          onCarryOver={jest.fn()}
          carrying={false}
          lines={todayLines(status, range(562, 581), none, 0, 0, undefined, 0)}
          goalLine={goalLine}
          {...over}
        />
      </ThemeProvider>
    </DesignProvider>,
  );
  await act(async () => {});
  return r.toJSON() as unknown as HostNode;
}
const line = <SetGoalLine onSet={onSet} onDismiss={onDismiss} />;
const ids = () => screen.queryAllByTestId(/^(today-(summary|cta|carry-over)|home-set-goal-line|beginner-add)$/, { includeHiddenElements: true }).map((el) => el.props.testID as string);

beforeEach(() => jest.clearAllMocks());
afterEach(async () => {
  await i18n.changeLanguage('en');
  jest.restoreAllMocks();
});

it('[HOME-12] last under the ring, after the catch-up; its words set a goal, × dismisses, and neither starts the revision', async () => {
  const onPrimary = jest.fn();
  await ring(line, { catchUp: { title: '20 pages from yesterday', label: '20 pages from yesterday' }, onPrimary });
  expect(ids()).toEqual(['today-summary', 'today-cta', 'today-carry-over', 'home-set-goal-line']);
  fireEvent.press(screen.getByTestId('home-set-goal'));
  expect([onSet.mock.calls.length, onDismiss.mock.calls.length]).toEqual([1, 0]);
  fireEvent.press(screen.getByTestId('home-set-goal-dismiss'));
  expect([onSet.mock.calls.length, onDismiss.mock.calls.length, onPrimary.mock.calls.length]).toEqual([1, 1, 0]);
  expect(screen.getByTestId('home-set-goal-dismiss').props.accessibilityLabel).toBe('Take “Set a memorizing goal” off Home');
});

it('[HOME-12] with no line the ring is drawn exactly as it was', async () => {
  const without = JSON.stringify(await ring(undefined));
  screen.unmount();
  expect(JSON.stringify(await ring(null))).toBe(without);
});

describe.each(['en', 'ar'] as const)('[HOME-12] in %s', (lang) => {
  const cases = (Object.keys(PHONES) as (keyof typeof PHONES)[]).flatMap((p) => (Object.keys(SIZES) as (keyof typeof SIZES)[]).map((s) => [p, s] as const));
  it.each(cases)('on an %s at the %s text it is whole, at most two lines, in the middle, and each part is 44 pt', async (phone, size) => {
    const { width, height } = PHONES[phone];
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale: SIZES[size] });
    await i18n.changeLanguage(lang);
    const tree = await ring(line);
    const row = find(tree, 'home-set-goal-line')!;
    const inside = width - 2 * 24;
    expect(tooWide(row, inside, SIZES[size])).toEqual([]);
    expect(allOf(row, 'Text').find((n) => n.props.testID !== 'icon-close')!.props.numberOfLines).toBeUndefined();
    // Two lines of the largest it grows to, at most.
    expect(heightOf(row, inside, SIZES[size])).toBeLessThanOrEqual(Math.max(48, 4 + 2 * 20 * 1.6));
    for (const id of ['home-set-goal', 'home-set-goal-dismiss']) expect(flatStyle(find(tree, id)!.props.style).minHeight).toBe(44);
    expect(flatStyle(find(tree, 'home-set-goal-dismiss')!.props.style).width).toBe(44);
    // As much room before the words as × has after them.
    expect(flatStyle((row.children![0] as HostNode).props.style).width).toBe(44);
  });

  it.each(cases)('on an %s at the %s text it adds no more under the ring than its own row less the room the ring had there', async (phone, size) => {
    const { width, height } = PHONES[phone];
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 3, fontScale: SIZES[size] });
    await i18n.changeLanguage(lang);
    const body = async (goalLine: React.ReactNode) => {
      const tree = await ring(goalLine);
      const h = heightOf(find(tree, 'today-ring-body')!, width, SIZES[size]);
      screen.unmount();
      return h;
    };
    const added = (await body(line)) - (await body(null));
    expect(added).toBeGreaterThan(0);
    expect(added).toBeLessThanOrEqual(size === 'usual' ? 28 : 48);
  });

  it.each(cases)('on an %s at the %s text what × says fits the bar’s two lines beside Undo', async (phone, size) => {
    await i18n.changeLanguage(lang);
    // UndoToast: 16 pt either side of the bar, 16 and 4 inside it, 8 between; its words and Undo grow to 1.4 (12 pt beside Undo).
    const scale = Math.min(1.4, SIZES[size]);
    const undo = lineWidth(t('common.undo'), 15 * scale, '600') + 24;
    const room = PHONES[phone].width - 32 - 20 - 8 - undo;
    expect(linesOf(t('home.memorizing.dismissed'), room, 15 * scale)).toBeLessThanOrEqual(2);
  });
});
