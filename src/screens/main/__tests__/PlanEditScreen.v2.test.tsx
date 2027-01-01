// The schedule editor in the new design (Home → Today's ⋯ → Edit schedule):
// the v2 top bar, flat sections, the day list's date column, v2 sheets and
// menus, the snackbar.
import React from 'react';
import { Modal, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { shownIn, typeIn, writtenIn } from '../../../../jest/nativeField';
import { PlanSheet } from '../../../components/plan/PlanSheet';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  useFrameCallback: () => ({ setActive: jest.fn(), isActive: false, callbackId: -1 }),
}));
require('react-native-gesture-handler/jestSetup');
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name, color }: { name: string; color?: string }) => <T testID={`icon-${name}`} style={{ color }} /> };
});
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'l', Medium: 'm', Heavy: 'h' },
  NotificationFeedbackType: { Success: 's', Warning: 'w' },
}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// Glass, when it shows, is a marker: the new design must have none.

// A gorhom sheet that shows its content once presented, with the frame it was given.
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react');
  const RN = require('react-native');
  const BottomSheetModal = React.forwardRef(
    (
      props: {
        children: React.ReactNode;
        backgroundComponent?: React.ComponentType<{ style: object }>;
        backdropComponent?: (p: object) => React.ReactNode;
        handleIndicatorStyle?: object;
        handleStyle?: object;
      },
      ref: React.Ref<unknown>,
    ) => {
      const [open, setOpen] = React.useState(false);
      React.useImperativeHandle(ref, () => ({ present: () => setOpen(true), dismiss: () => setOpen(false) }));
      if (!open) return null;
      const Background = props.backgroundComponent;
      return (
        <RN.View testID="gorhom-sheet">
          {props.backdropComponent?.({ style: undefined, animatedIndex: { value: 0 }, animatedPosition: { value: 0 } })}
          {Background ? <Background style={{}} /> : null}
          <RN.View testID="gorhom-handle" style={[props.handleStyle, props.handleIndicatorStyle]} />
          {props.children}
        </RN.View>
      );
    },
  );
  return {
    BottomSheetModal,
    BottomSheetModalProvider: ({ children }: { children: React.ReactNode }) => children,
    BottomSheetBackdrop: (p: { style?: object; opacity?: number }) => (
      <RN.View testID="gorhom-backdrop" style={[{ backgroundColor: 'black' }, p.style]} opacity={p.opacity} />
    ),
    BottomSheetView: RN.View,
    BottomSheetScrollView: RN.ScrollView,
    BottomSheetFlatList: RN.FlatList,
    BottomSheetTextInput: RN.TextInput,
  };
});

const mockNavigation = {
  goBack: jest.fn(),
  navigate: jest.fn(),
  setOptions: jest.fn(),
  setParams: jest.fn(),
  dispatch: jest.fn(),
  popTo: jest.fn(),
  addListener: jest.fn(() => () => undefined),
};
const mockRoute: { key: string; params: Record<string, unknown> | undefined } = { key: 'r', params: undefined };
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => mockRoute,
  // Leaving with changes is refused by the native stack (TAB-4): nothing leaves in these tests.
  usePreventRemove: () => undefined,
}));

const mockApp: Record<string, unknown> = {};
jest.mock('../../../context/AppContext', () => ({ useApp: () => mockApp }));

import PlanEditScreen from '../PlanEditScreen';
import PlanDayEditScreen from '../PlanDayEditScreen';
import { DesignProvider } from '../../../design/DesignContext';
import { ThemeProvider } from '../../../context/ThemeContext';
import { UndoToast } from '../../../components/revision/UndoToast';
import { DEFAULT_ACCENT, paletteV2, radiusV2, typeV2 } from '../../../theme/v2';
import type { SavedPlan, User, UserPage } from '../../../types';

const palette = paletteV2(false, DEFAULT_ACCENT);
const flat = (style: unknown): Record<string, unknown> => ({ ...(StyleSheet.flatten(style as never) as object) });
const colorOf = (testID: string) => flat(screen.getByTestId(testID).props.style).color;

const baseUser: User = {
  id: 'u1',
  createdAt: '2026-01-01T12:00:00Z',
  smartTrackingEnabled: false,
  hasSeenSmartTrackingPreview: false,
  dailyPageCapacity: 3,
  scheduleMode: 'pages',
  dailyJuzCount: 1,
  reminderTime: '08:00',
  notificationsEnabled: true,
  currentMemorizationJuz: null,
  currentMemorizationPage: null,
  currentKhatamPage: 1,
  customPlan: null,
  savedPlans: [],
  streak: 0,
  lastRevisionDate: null,
  memorizedSurahs: [],
  fajrBoundaryEnabled: false,
  locationCoords: null,
  fajrCalculationMethod: 'NorthAmerica',
  scheduleAnchorDate: '2026-01-01T12:00:00Z',
};

// Juz 1 and a half (30 pages) at 3 a day: a 10-day cycle, so the list folds at 7.
const memorized: UserPage[] = Array.from({ length: 30 }, (_, i) => ({
  pageNumber: i + 1,
  status: 'memorized',
  dateMemorized: '2025-01-01',
  weaknessRating: 4,
  lastRevisedDate: null,
  totalRevisionCount: 0,
  skipCount: 0,
}));

const saved: SavedPlan = {
  id: 'p1',
  name: 'Ramadan rotation',
  days: [[1, 2], [3, 4]],
  direction: 'forward',
  createdAt: '2026-10-01T00:00:00Z',
};

function ui(el: React.ReactElement) {
  return (
    <DesignProvider initial={{}}>
      <ThemeProvider>{el}</ThemeProvider>
    </DesignProvider>
  );
}

async function mount(el: React.ReactElement) {
  render(ui(el));
  await act(async () => {});
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@revisely_theme_v2', 'light');
  mockRoute.params = undefined;
  Object.assign(mockApp, {
    user: { ...baseUser, savedPlans: [saved] },
    pages: memorized,
    logs: [],
    saveUser: jest.fn(async () => undefined),
  });
});

describe('the schedule’s help (HELP-1, HELP-3)', () => {
  it('a ? before Save; its sheet explains the cycle, and with Smart Tracking off a new plan has no weakest first', async () => {
    Object.assign(mockApp, { user: { ...baseUser, smartTrackingEnabled: false } });
    await mount(<PlanEditScreen />);
    fireEvent.press(await screen.findByTestId('help-button-schedule'));
    expect(await screen.findByTestId('help-sheet-schedule')).toBeTruthy();
    expect(screen.getByText('How the schedule works')).toBeTruthy();
    expect(screen.getByTestId('help-topic-schedule.cycle')).toBeTruthy();
    expect(screen.getByTestId('help-topic-schedule.new.off')).toBeTruthy();
    expect(screen.queryByTestId('help-topic-schedule.new')).toBeNull();
    expect(screen.queryByText(/weakest/i)).toBeNull();
  });

  it('with Smart Tracking on, a new plan can put the weakest pages first', async () => {
    Object.assign(mockApp, { user: { ...baseUser, smartTrackingEnabled: true } });
    await mount(<PlanEditScreen />);
    fireEvent.press(await screen.findByTestId('help-button-schedule'));
    expect(await screen.findByTestId('help-topic-schedule.new')).toBeTruthy();
    expect(screen.queryByTestId('help-topic-schedule.new.off')).toBeNull();
  });

  it('[HELP-4] an account that isn’t a tester has the ? too, and so does a tester', async () => {
    for (const user of [baseUser, { ...baseUser, previewTester: false }, { ...baseUser, previewTester: true }]) {
      Object.assign(mockApp, { user });
      await mount(<PlanEditScreen />);
      await act(async () => {});
      expect(screen.getByTestId('help-button-schedule')).toBeTruthy();
      screen.unmount();
    }
  });
});

describe('the schedule in the new design', () => {
  it('[REVO-43] a schedule Revo drafted opens filled in, marked not saved, with Save on; nothing is saved yet', async () => {
    // 30 pages at 5 a day with one weekday off: 6 days fit in one week, so a round of 7 days with 1 rest day.
    mockRoute.params = { draft: { mode: 'pages', perDay: 5, restDays: [5] } };
    await mount(<PlanEditScreen />);
    expect(mockNavigation.setParams).toHaveBeenCalledWith({ draft: undefined });
    expect(screen.getByTestId('plan-revo-draft')).toBeTruthy();
    expect(screen.getByText('Revo’s schedule, not saved yet. Nothing changes until you tap Save.')).toBeTruthy();
    expect(screen.getByText('5 pages a day')).toBeTruthy();
    expect(screen.getByText('Every page comes round every 7 days')).toBeTruthy();
    expect(screen.getByTestId('plan-save').props.accessibilityState).toMatchObject({ disabled: false });
    expect(mockApp.saveUser).not.toHaveBeenCalled();
  });

  it('[REVO-43] the draft’s daily amount: Daily amount shows it, marked not saved; its sheet changes the draft; Save keeps it with the days', async () => {
    // Majd, Nov 26 2026: "update the daily amount row if it decides to change the amount because it can be confusing to
    // the user if the two disagree". 30 pages, 4 a day with Fridays off: 8 days of pages fit in two weeks of 6, so the 30
    // pages spread over 12 days, 2 or 3 a day.
    mockRoute.params = { draft: { mode: 'pages', perDay: 4, restDays: [5] } };
    await mount(<PlanEditScreen />);
    expect(screen.getByText('2–3 pages a day')).toBeTruthy();
    expect(screen.getByTestId('plan-quota').props.accessibilityLabel).toBe('Daily amount, 2–3 pages, Revo’s draft, not saved yet');
    expect(screen.getByText('Revo’s draft, not saved yet')).toBeTruthy();

    // Its sheet starts from the draft (3, the most on a day) and changes the draft, not the setting: 6 a day with Fridays
    // off is one week, 5 a day.
    fireEvent.press(screen.getByTestId('plan-quota'));
    const sheet = screen.getAllByTestId('gorhom-sheet').find((s) => within(s).queryByText('Part of Revo’s schedule: it changes the days, and nothing is saved until you tap Save.'))!;
    for (let i = 0; i < 3; i++) fireEvent.press(within(sheet).getByLabelText('Increase pages per day'));
    await act(async () => {
      fireEvent.press(within(sheet).getByText('Save'));
    });
    expect(mockApp.saveUser).not.toHaveBeenCalled();
    expect(screen.getByText('5 pages a day')).toBeTruthy();
    expect(screen.getByText('Every page comes round every 7 days')).toBeTruthy();
    expect(screen.getByTestId('plan-quota').props.accessibilityLabel).toBe('Daily amount, 5 pages, Revo’s draft, not saved yet');

    // Save keeps the amount with the days: Daily amount, Home and Revo agree afterwards.
    await act(async () => {
      fireEvent.press(screen.getByTestId('plan-save'));
    });
    const saved = (mockApp.saveUser as jest.Mock).mock.calls.at(-1)[0] as User;
    expect(saved.customPlan?.days).toHaveLength(7);
    expect(saved).toMatchObject({ scheduleMode: 'pages', dailyPageCapacity: 5 });
  });

  it('[REVO-43] a juz draft saves its juz a day; with no draft the amount is left as it was', async () => {
    mockRoute.params = { draft: { mode: 'juz', perDay: 1 } };
    await mount(<PlanEditScreen />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('plan-save'));
    });
    expect((mockApp.saveUser as jest.Mock).mock.calls.at(-1)[0]).toMatchObject({ scheduleMode: 'juz', dailyJuzCount: 1, dailyPageCapacity: baseUser.dailyPageCapacity });
  });

  it('a v2 top bar: back, the title, Save as a solid pill (off until something changes)', async () => {
    await mount(<PlanEditScreen />);
    expect(flat(screen.getByTestId('plan-edit').props.style).backgroundColor).toBe(palette.bg);
    expect(screen.getByRole('header', { name: 'Edit schedule' })).toBeTruthy();
    expect(flat(screen.getByText('Edit schedule').props.style)).toMatchObject({ ...typeV2.barTitle, color: palette.text });
    const save = screen.getByTestId('plan-save');
    expect(flat(save.props.style).backgroundColor).toBe(palette.primary);
    expect(save.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(screen.getByTestId('back'));
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  it('[SCHED-7] tidied (option A): Daily amount first, the days unfolded, Create new plan and Saved plans as two rows', async () => {
    await mount(<PlanEditScreen />);
    expect(flat(screen.getByText('Your days').props.style)).toMatchObject({ fontWeight: '600', color: palette.text });
    for (const label of ['Daily amount', 'Show all 10 days', 'Add rest day', 'Create new plan', 'Saved plans', 'Tap a day to change what’s on it.']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    for (const gone of ['Cycle', 'More', 'Save current plan…', 'Use automatic schedule']) {
      expect(screen.queryByText(gone)).toBeNull();
    }
    // Daily amount comes before the days.
    const ids = ['plan-quota', 'day-list', 'plan-create'];
    const order = screen.UNSAFE_root
      .findAll((n: { props: { testID?: unknown }; type: unknown }) => typeof n.props.testID === 'string' && ids.includes(n.props.testID) && typeof n.type !== 'string')
      .map((n: { props: { testID?: unknown } }) => n.props.testID);
    expect([...new Set(order)]).toEqual(['plan-quota', 'day-list', 'plan-create']);
    // Running behind? (push back / skip ahead a day) is gone: Home's Jump to… moves where today starts.
    expect(screen.queryByText('Running behind?')).toBeNull();
    expect(screen.queryByTestId('plan-timing')).toBeNull();
    expect(screen.queryByText('Create New Plan')).toBeNull();
    // "Show all" is a link; actions read in ink.
    expect(flat(screen.getByText('Show all 10 days').props.style).color).toBe(palette.link);
    expect(flat(screen.getByText('Create new plan').props.style).color).toBe(palette.text);
    // How much a day, and how often each page comes round; never "Automatic".
    expect(within(screen.getByTestId('plan-hero')).getByText('3 pages a day')).toBeTruthy();
    expect(within(screen.getByTestId('plan-hero')).getByText('Every page comes round every 10 days')).toBeTruthy();
    expect(within(screen.getByTestId('plan-hero')).queryByText('Automatic')).toBeNull();
  });

  it('the days: the date column in sentence case, today in the accent, content as a feed row', async () => {
    await mount(<PlanEditScreen />);
    expect(screen.getByTestId('day-item-6')).toBeTruthy();
    expect(screen.queryByTestId('day-item-7')).toBeNull();
    const today = within(screen.getByTestId('date-badge-0')).getByText('Today');
    expect(flat(today.props.style).color).toBe(palette.accentText);
    expect(screen.queryByText('TODAY')).toBeNull();
    expect(flat(screen.getByTestId('day-title-0').props.style)).toMatchObject({ ...typeV2.name, color: palette.text });
    // The drop target and the hairlines in tokens.
    expect(flat(screen.getByTestId('day-target-0').props.style).backgroundColor).toBe(palette.accentSubtle);
    expect(flat(screen.getByTestId('day-separator-0').props.style)).toMatchObject({
      backgroundColor: palette.separator,
      height: 0.5,
    });
    // Lifted: on the quiet fill with an edge, no shadow.
    const lifted = flat(screen.getByTestId('day-lifted-0').props.style);
    expect(lifted).toMatchObject({ backgroundColor: palette.fill, borderColor: palette.handle, borderRadius: radiusV2.media });
    expect(lifted.shadowOpacity).toBeUndefined();
    // Delete on the destructive fill.
    expect(flat(screen.getByTestId('day-delete-fill-0').props.style).backgroundColor).toBe(palette.redFill);
    expect(flat(within(screen.getByTestId('day-delete-0')).getByText('Delete').props.style).color).toBe(palette.onRedFill);

    fireEvent.press(screen.getByTestId('plan-show-all'));
    expect(screen.getByTestId('day-item-9')).toBeTruthy();
  });

  it('an edit shows "Unsaved changes" in the accent and turns Save on; saving buzzes once', async () => {
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-add-day'));
    expect(colorOf('plan-dirty')).toBe(palette.accentText);
    // [MEM-6] Saving the edit makes the automatic schedule a custom plan: said before Save.
    expect(screen.getByTestId('plan-custom-note')).toBeTruthy();
    expect(screen.getByTestId('plan-save').props.accessibilityState).toMatchObject({ disabled: false });
    // Taps don't buzz.
    expect(Haptics.selectionAsync).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByTestId('plan-save'));
    });
    expect(mockApp.saveUser).toHaveBeenCalledWith(
      expect.objectContaining({ customPlan: expect.objectContaining({ days: expect.any(Array) }) }),
    );
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(1);
  });

  it('deleting a day shows the snackbar: ink ground, Undo puts the day back', async () => {
    await mount(<PlanEditScreen />);
    const before = screen.getByTestId('day-item-1').props.accessibilityLabel;
    fireEvent(screen.getByTestId('day-item-1'), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
    await act(async () => {});
    const toast = screen.getByTestId('undo-toast');
    expect(within(toast).getByText(/deleted$/)).toBeTruthy();
    const bar = flat(screen.getByTestId('undo-toast-bar').props.style);
    expect(bar.backgroundColor).toBe(palette.text);
    expect(bar.shadowOpacity).toBeUndefined();
    expect(flat(within(toast).getByText(/deleted$/).props.style).color).toBe(palette.bg);
    fireEvent.press(screen.getByTestId('undo-toast-action'));
    await act(async () => {});
    expect(screen.queryByTestId('undo-toast')).toBeNull();
    expect(screen.getByTestId('day-item-1').props.accessibilityLabel).toBe(before);
  });

  it('Daily amount: a v2 sheet (solid, 20pt corners, v2 handle and backdrop), pill tabs, a quiet stepper', async () => {
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-quota'));
    const sheet = screen.getByTestId('gorhom-sheet');
    expect(flat(within(sheet).getByTestId('plan-sheet-background').props.style)).toMatchObject({
      backgroundColor: palette.sheet,
      borderTopLeftRadius: radiusV2.sheet,
    });
    expect(flat(within(sheet).getByTestId('gorhom-handle').props.style).backgroundColor).toBe(palette.handle);
    const backdrop = within(sheet).getByTestId('gorhom-backdrop');
    expect(flat(backdrop.props.style).backgroundColor).toBe(palette.overlay);
    expect(backdrop.props.opacity).toBe(1);
    expect(flat(within(sheet).getByText('Daily amount').props.style)).toMatchObject({ ...typeV2.sheetTitle, color: palette.text });
    expect(flat(within(sheet).getByText('Save').props.style)).toMatchObject({ fontWeight: '600', color: palette.text });
    expect(flat(within(sheet).getByTestId('pill-pages').props.style).backgroundColor).toBe(palette.primary);

    fireEvent.press(within(sheet).getByLabelText('Increase pages per day'));
    expect(within(sheet).getByText('4')).toBeTruthy();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    fireEvent.press(within(sheet).getByTestId('pill-juz'));
    expect(within(sheet).getByText('Ajzaʼ per day')).toBeTruthy();
  });

  it('Saved plans opens a sheet: each plan with Load and a bin, and Save current plan…', async () => {
    const { Alert } = require('react-native');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-saved-plans'));
    await act(async () => {});
    const sheet = screen.getByTestId('saved-plans-sheet');
    expect(within(sheet).getByText('Ramadan rotation')).toBeTruthy();
    expect(within(sheet).getByText('2-day cycle')).toBeTruthy();
    expect(within(sheet).getByText('Save current plan…')).toBeTruthy();
    fireEvent.press(screen.getByTestId('saved-plan-delete-p1'));
    expect(alert.mock.calls.at(-1)![0]).toBe('Delete "Ramadan rotation"?');
    fireEvent.press(screen.getByTestId('saved-plan-load-p1'));
    await act(async () => {});
    expect(within(screen.getByTestId('plan-hero')).getByText('Every page comes round every 2 days')).toBeTruthy();
    expect(screen.getByTestId('plan-dirty')).toBeTruthy();
    alert.mockRestore();
  });

  it('the plan builder: pill tabs for the kind, the preview days on hairlines with their dates', async () => {
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-create'));
    const sheet = screen.getByTestId('gorhom-sheet');
    expect(within(sheet).getByText('New plan')).toBeTruthy();
    expect(flat(within(sheet).getByTestId('pill-balanced').props.style).backgroundColor).toBe(palette.primary);
    expect(within(sheet).getByTestId('day-row-0')).toBeTruthy();
    expect(flat(within(within(sheet).getByTestId('date-badge-0')).getByText('Today').props.style).color).toBe(
      palette.accentText,
    );
  });
});

describe('a day in the new design', () => {
  beforeEach(() => {
    mockRoute.params = { dayIndex: 0, initialPages: [1, 2, 3] };
  });

  it('a v2 top bar back to the schedule, what is on the day as the title, flat rows', async () => {
    await mount(<PlanDayEditScreen />);
    expect(screen.getByRole('header', { name: 'Today' })).toBeTruthy();
    expect(flat(screen.getByRole('header', { name: 'Juz 1' }).props.style)).toMatchObject({ ...typeV2.title, color: palette.text });
    expect(screen.getByText('Add or remove content')).toBeTruthy();
    expect(flat(screen.getByText('Make rest day').props.style).color).toBe(palette.red);
    // Edit is a link; editing shows red remove buttons.
    expect(flat(screen.getByText('Edit').props.style).color).toBe(palette.link);
    fireEvent.press(screen.getByLabelText('Edit'));
    expect(screen.getByTestId('remove-surah-1')).toBeTruthy();
    expect(flat(within(screen.getByTestId('remove-surah-1')).getByTestId('icon-remove-circle-outline').props.style).color).toBe(
      palette.red,
    );
    fireEvent.press(screen.getByLabelText('Back to schedule'));
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  it('[ACT-24] from “Add to plan”: the pages added to the day are an edit, saying it is every cycle; back hands them to the plan', async () => {
    mockRoute.params = { dayIndex: 1, initialPages: [1, 2, 3, 4], basePages: [1, 2], note: 'Saving the plan adds Al-Baqarah 1–16 to this day in every cycle.' };
    await mount(<PlanDayEditScreen />);
    expect(screen.getByTestId('plan-day-note').props.children).toMatch(/every cycle\.$/);
    expect(screen.getByText(/Edited$/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Back to schedule'));
    // Into the plan's draft, which is saved from the plan (nothing is saved here).
    expect(mockNavigation.popTo).toHaveBeenCalledWith('PlanEdit', { editedDay: { index: 1, pages: [1, 2, 3, 4] } }, { merge: true });
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
  });

  it('the picker: search on the quiet fill, pill tabs, rows checked in ink', async () => {
    await mount(<PlanDayEditScreen />);
    fireEvent.press(screen.getByTestId('day-pick'));
    const sheet = screen.getByTestId('gorhom-sheet');
    expect(within(sheet).getByText("Today's revision")).toBeTruthy();
    expect(flat(within(sheet).getByTestId('picker-search-field').props.style).backgroundColor).toBe(palette.fill);
    expect(within(sheet).getByTestId('picker-search').props.placeholderTextColor).toBe(palette.secondary);
    expect(within(sheet).getByTestId('picker-tabs')).toBeTruthy();
    expect(flat(within(sheet).getByTestId('pill-surah').props.style).backgroundColor).toBe(palette.primary);
    // Al-Fatiha is wholly on the day: checked, in ink and semibold. A tap unchecks it.
    const fatiha = () => within(screen.getByTestId('gorhom-sheet')).getByTestId('picker-item-surah:1');
    expect(flat(within(fatiha()).getByTestId('icon-checkmark').props.style).color).toBe(palette.text);
    expect(flat(within(fatiha()).getByText('Al-Fatihah').props.style)).toMatchObject({ fontWeight: '600', color: palette.text });
    fireEvent.press(fatiha());
    expect(within(fatiha()).queryByTestId('icon-checkmark')).toBeNull();
  });

  it('[SEARCH-5] its search: the app writes into the field only to clear it, and it is empty once the picker has gone', async () => {
    await mount(<PlanDayEditScreen />);
    fireEvent.press(screen.getByTestId('day-pick'));
    const field = () => screen.getByTestId('picker-search');
    for (const typed of ['b', 'ba', 'baq']) typeIn(fireEvent, field(), typed);
    expect(screen.getByTestId('picker-item-surah:2')).toBeTruthy();
    expect(screen.queryByTestId('picker-item-surah:1')).toBeNull();
    expect(shownIn(field())).toBe('baq');
    expect(writtenIn(field())).toEqual([]);
    fireEvent.press(screen.getByLabelText('Clear search'));
    expect(shownIn(field())).toBe('');
    expect(screen.getByTestId('picker-item-surah:1')).toBeTruthy();

    typeIn(fireEvent, field(), 'baq');
    // The sheet says it has gone.
    const sheet = screen.UNSAFE_getAllByType(PlanSheet).find((el) => el.props.title === "Today's revision")!;
    act(() => sheet.props.onDismiss());
    expect(shownIn(field())).toBe('');
  });
});

describe('the snackbar elsewhere (reader, session)', () => {
  it('is the same ink bar in the new design', async () => {
    render(ui(<UndoToast visible message="Pages cleared" onUndo={jest.fn()} onDismiss={jest.fn()} />));
    await act(async () => {});
    expect(flat(screen.getByTestId('undo-toast-bar').props.style)).toMatchObject({
      backgroundColor: palette.text,
      borderRadius: radiusV2.media,
    });
    expect(flat(screen.getByText('Pages cleared').props.style).color).toBe(palette.bg);
  });
});

// Saving a new plan and today's revision (the 1.0.2 report: "I created a new plan
// and loaded it but it didn't update my revision for today").
describe('a new plan and today', () => {
  const { applyCarryOver } = require('../../../lib/carryOver');
  const { generateDailyAssignment } = require('../../../lib/algorithm');
  const { dateToLocalISODay } = require('../../../lib/schedulePlans');
  const { Alert } = require('react-native');
  const revisionDate = new Date();
  revisionDate.setHours(0, 0, 0, 0);
  const TODAY = dateToLocalISODay(revisionDate);
  const tomorrow = new Date(revisionDate.getFullYear(), revisionDate.getMonth(), revisionDate.getDate() + 1);
  const yesterday = new Date(revisionDate.getFullYear(), revisionDate.getMonth(), revisionDate.getDate() - 1);
  const todayOf = (u: User, date = revisionDate) => generateDailyAssignment(memorized, [], u, date).pages;
  const sessionLog = (date: string, assignedPages: number[], pagesRevised: number[]) => ({
    id: date,
    date,
    assignedPages,
    pagesRevised,
    pagesSkipped: [],
    weaknessUpdates: [],
    durationMinutes: 5,
  });
  // Yesterday's pages 28 and 29 weren't finished and were added to today.
  const withLeftovers = (): User =>
    applyCarryOver({ ...baseUser, savedPlans: [saved] }, memorized, [28, 29], revisionDate);

  async function loadSavedPlanAndSave() {
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-saved-plans'));
    await act(async () => {});
    fireEvent.press(screen.getByTestId('saved-plan-load-p1'));
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByTestId('plan-save'));
    });
  }
  const savedUser = (): User => (mockApp.saveUser as jest.Mock).mock.calls.at(-1)[0];

  it('nothing revised today: today becomes the plan’s first day, without yesterday’s leftovers on top', async () => {
    mockApp.user = withLeftovers();
    expect(todayOf(mockApp.user as User).slice(0, 2)).toEqual([28, 29]);
    mockApp.logs = [sessionLog(dateToLocalISODay(yesterday), [28, 29, 30], [30])];
    await loadSavedPlanAndSave();
    expect(todayOf(savedUser())).toEqual([1, 2]);
    expect(todayOf(savedUser(), tomorrow)).toEqual([3, 4]);
  });

  it('part of today revised: no question; today switches, the revised page stays on it (counted)', async () => {
    mockApp.user = withLeftovers();
    mockApp.logs = [sessionLog(TODAY, todayOf(mockApp.user as User), [28])];
    await loadSavedPlanAndSave();
    expect(screen.queryByTestId('plan-start-menu')).toBeNull();
    expect(todayOf(savedUser())).toEqual([28, 1, 2]);
    expect(todayOf(savedUser(), tomorrow)).toEqual([3, 4]);
  });

  it('today already done: today still switches to the new plan, nothing deferred, nothing asked', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockApp.user = withLeftovers();
    const before = todayOf(mockApp.user as User);
    mockApp.logs = [sessionLog(TODAY, before, before)];
    await loadSavedPlanAndSave();
    expect(todayOf(savedUser())).toEqual([...before, 1, 2].filter((p, i, a) => a.indexOf(p) === i));
    expect(todayOf(savedUser(), tomorrow)).toEqual([3, 4]);
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('5 of 10 done, today and tomorrow swapped in the editor: 5 of 15, saved without a question', async () => {
    const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    mockApp.user = {
      ...baseUser,
      dailyPageCapacity: 10,
      customPlan: { days: [range(1, 10), range(11, 20), range(21, 30)], cycleStartDate: TODAY, direction: 'forward' },
    };
    mockApp.logs = [sessionLog(TODAY, range(1, 10), range(1, 5))];
    await mount(<PlanEditScreen />);
    // Today's day moved down a place: tomorrow's pages come to today.
    fireEvent(screen.getByTestId('day-item-0'), 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByTestId('plan-save'));
    });
    const today = todayOf(savedUser());
    expect(today).toEqual([...range(1, 5), ...range(11, 20)]);
    expect(today.filter((p: number) => p <= 5)).toHaveLength(5);
    expect(todayOf(savedUser(), tomorrow)).toEqual(range(1, 10));
  });

  it('Use automatic schedule: today switches to the automatic day (leftovers go)', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    mockApp.user = { ...withLeftovers(), customPlan: { days: [[1, 2], [3, 4]], cycleStartDate: TODAY, direction: 'forward' } };
    mockApp.logs = [];
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-automatic'));
    const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
    await act(async () => {
      buttons.find((b) => b.text === 'Use Automatic')!.onPress!();
    });
    const automatic = { ...baseUser, customPlan: null };
    expect(todayOf(savedUser())).toEqual(todayOf(automatic));
    alert.mockRestore();
  });
});

describe('the plan’s name in the header (SCHED-7)', () => {
  const { dateToLocalISODay } = require('../../../lib/schedulePlans');
  const day0 = new Date();
  day0.setHours(0, 0, 0, 0);
  const TODAY = dateToLocalISODay(day0);
  const hero = () => screen.getByTestId('plan-hero');
  const savedUser = (): User => (mockApp.saveUser as jest.Mock).mock.calls.at(-1)[0];
  const live = (name?: string) => ({
    days: [[1, 2, 3], [4, 5, 6], [7, 8, 9]],
    cycleStartDate: TODAY,
    direction: 'forward' as const,
    ...(name ? { name } : {}),
  });

  async function loadSaved() {
    fireEvent.press(screen.getByTestId('plan-saved-plans'));
    await act(async () => {});
    fireEvent.press(screen.getByTestId('saved-plan-load-p1'));
    await act(async () => {});
  }
  async function save() {
    await act(async () => {
      fireEvent.press(screen.getByTestId('plan-save'));
    });
  }
  async function saveCurrentAs(name: string) {
    fireEvent.press(screen.getByTestId('plan-saved-plans'));
    await act(async () => {});
    fireEvent.press(screen.getByTestId('plan-save-current'));
    fireEvent.changeText(screen.getByTestId('plan-name'), name);
    await act(async () => {
      fireEvent.press(within(screen.getAllByTestId('gorhom-sheet').at(-1)!).getByText('Save'));
    });
  }

  it('[SEARCH-5] the name typed: the app writes nothing into the field as it is typed, and it is empty when opened again', async () => {
    await mount(<PlanEditScreen />);
    const sheet = () => screen.getAllByTestId('gorhom-sheet').at(-1)!;
    const open = async () => {
      if (!screen.queryByTestId('plan-save-current')) fireEvent.press(screen.getByTestId('plan-saved-plans'));
      await act(async () => {});
      fireEvent.press(screen.getByTestId('plan-save-current'));
      await act(async () => {});
    };
    const field = () => screen.getByTestId('plan-name');
    await open();
    expect(shownIn(field())).toBe('');
    for (const typed of ['ر', 'رم', 'رمض', 'رمضان', 'Ramadn', 'Ramadan ']) typeIn(fireEvent, field(), typed);
    expect(writtenIn(field())).toEqual([]);
    fireEvent.press(within(sheet()).getByText('Cancel'));
    await act(async () => {});
    expect(screen.queryByTestId('plan-name')).toBeNull();
    expect(mockApp.saveUser).not.toHaveBeenCalled();

    await open();
    expect(shownIn(field())).toBe('');
    for (const typed of ['ر', 'رمضان']) typeIn(fireEvent, field(), typed);
    await act(async () => void fireEvent.press(within(sheet()).getByText('Save')));
    expect(savedUser().savedPlans!.at(-1)).toMatchObject({ name: 'رمضان' });
  });

  it('[SCHED-7] a loaded saved plan is named in the header, and saving it keeps the name', async () => {
    await mount(<PlanEditScreen />);
    expect(screen.queryByTestId('plan-name-line')).toBeNull();
    await loadSaved();
    expect(within(hero()).getByText('Ramadan rotation')).toBeTruthy();
    await save();
    expect(savedUser().customPlan).toMatchObject({ name: 'Ramadan rotation', days: [[1, 2], [3, 4]] });
  });

  it('[SCHED-7] a named live plan shows its name; an edit keeps it, with “Unsaved changes” until saved', async () => {
    mockApp.user = { ...baseUser, savedPlans: [saved], customPlan: live('Weekdays') };
    await mount(<PlanEditScreen />);
    expect(within(hero()).getByText('Weekdays')).toBeTruthy();
    expect(screen.queryByTestId('plan-dirty')).toBeNull();
    fireEvent.press(screen.getByTestId('plan-add-day'));
    expect(within(hero()).getByText('Weekdays')).toBeTruthy();
    expect(screen.getByTestId('plan-dirty')).toBeTruthy();
    await save();
    expect(savedUser().customPlan).toMatchObject({ name: 'Weekdays' });
    expect(savedUser().customPlan!.days).toHaveLength(4);
  });

  it('[SCHED-7] a custom plan without a name has no name line: how much a day and how often, never “Custom plan”', async () => {
    mockApp.user = { ...baseUser, savedPlans: [saved], customPlan: live() };
    await mount(<PlanEditScreen />);
    expect(screen.queryByTestId('plan-name-line')).toBeNull();
    expect(within(hero()).getByText('3 pages a day')).toBeTruthy();
    expect(within(hero()).getByText('Every page comes round every 3 days')).toBeTruthy();
    expect(within(hero()).queryByText('Custom plan')).toBeNull();
    // Daily amount says the plan's days stay as they are.
    fireEvent.press(screen.getByTestId('plan-quota'));
    expect(screen.getByText('Your plan’s days stay as they are. To use this amount, choose “Create new plan”.')).toBeTruthy();
  });

  it('[SCHED-7] “Create new plan” makes a plan with no name, saved without one', async () => {
    mockApp.user = { ...baseUser, savedPlans: [saved], customPlan: live('Weekdays') };
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-create'));
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('gorhom-sheet')).getByText('Apply'));
    });
    expect(screen.queryByTestId('plan-name-line')).toBeNull();
    await save();
    expect(savedUser().customPlan).not.toHaveProperty('name');
  });

  // The mushaf's own ajzaʼ (Majd, Dec 30 2026): Juz 21 is 402-421, and Al-'Ankabut (396-404) crosses into it.
  it('[SCHED-2] By Juz: “Today starts at” names where the juz starts, and the plan saved is whole ajzaʼ', async () => {
    const at = (pageNumber: number): UserPage => ({ ...memorized[0], pageNumber });
    const run = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    // Today starts on 410, inside Juz 21.
    mockApp.user = { ...baseUser, customPlan: { ...live(), days: [run(410, 421), run(382, 409)] } };
    mockApp.pages = run(382, 421).map(at);
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-create'));
    const builder = () => within(screen.getAllByTestId('gorhom-sheet')[0]);
    const label = () => builder().getByLabelText(/^Today starts at /).props.accessibilityLabel;
    expect(label()).toMatch(/410/);
    fireEvent.press(builder().getByText('By Juz'));
    expect(label()).toMatch(/^Today starts at Juz 21, .*402/);
    expect(builder().getByText(/so a surah can carry on the next day/)).toBeTruthy();
    // The picker opens on the ajzaʼ, today's checked, and says a pick means its whole juz.
    fireEvent.press(builder().getByLabelText(/^Today starts at /));
    expect(screen.getByText(/Today is the juz that holds your choice/)).toBeTruthy();
    // Where it runs wraps on a small phone, its count whole (on an iPhone SE it read "An-Naml to Al-'Ankabut · 20 pa…").
    const runs = within(screen.getByTestId('picker-item-juz:20')).getByText(/Naml to/);
    expect(runs.props.numberOfLines).toBe(2);
    expect(runs.props.children).toBe("An\u2011Naml to Al\u2011'Ankabut · 20\u00a0pages");
    // Typed with an ordinary hyphen and space, both are found.
    for (const typed of ['An-Naml', '20 pages']) {
      fireEvent.changeText(screen.getByPlaceholderText(/Search surahs/), typed);
      expect(screen.getByTestId('picker-item-juz:20')).toBeTruthy();
    }
    fireEvent.press(within(screen.getAllByTestId('gorhom-sheet')[1]).getByText('Juz 20'));
    expect(label()).toMatch(/^Today starts at Juz 20, .*382/);
    await act(async () => {
      fireEvent.press(builder().getByText('Apply'));
    });
    await save();
    expect(savedUser().customPlan!.days).toEqual([run(382, 401), run(402, 421)]);
  });

  it('[SCHED-7] saving the live custom plan under a name names it at once, without touching its days', async () => {
    mockApp.user = { ...baseUser, savedPlans: [saved], customPlan: live() };
    await mount(<PlanEditScreen />);
    await saveCurrentAs('Weekdays');
    const after = savedUser();
    expect(after.customPlan).toEqual(live('Weekdays'));
    expect(after.savedPlans.map((p) => p.name)).toEqual(['Ramadan rotation', 'Weekdays']);
    expect(within(hero()).getByText('Weekdays')).toBeTruthy();
  });

  it('[SCHED-7] saving an edited draft under a name names the draft; Save then keeps the name', async () => {
    mockApp.user = { ...baseUser, savedPlans: [saved], customPlan: live() };
    await mount(<PlanEditScreen />);
    fireEvent.press(screen.getByTestId('plan-add-day'));
    await saveCurrentAs('Weekdays');
    // The saved plan is stored; the live plan waits for Save, like the edit.
    expect(savedUser().customPlan).toEqual(live());
    expect(within(hero()).getByText('Weekdays')).toBeTruthy();
    expect(screen.getByTestId('plan-dirty')).toBeTruthy();
    await save();
    expect(savedUser().customPlan).toMatchObject({ name: 'Weekdays' });
    expect(savedUser().customPlan!.days).toHaveLength(4);
  });

  it('[SCHED-7] on the automatic schedule, saving it under a name keeps a copy and leaves it automatic', async () => {
    await mount(<PlanEditScreen />);
    await saveCurrentAs('Weekdays');
    expect(savedUser().customPlan).toBeNull();
    expect(screen.queryByTestId('plan-name-line')).toBeNull();
    expect(screen.queryByTestId('plan-dirty')).toBeNull();
  });
});

describe('memorized pages a custom plan doesn’t hold (MEM-6)', () => {
  const today = new Date();
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  // Pages 1–30 memorized, the plan holding 1–28; and An-Nas alone memorized on the last page.
  // An account that isn't a tester (previewTester unset): MEM-6 is everyone's since the November 2026 release.
  const withPlan = (custom = true) => {
    Object.assign(mockApp, {
      user: { ...baseUser, customPlan: custom ? { days: [range(1, 10), range(11, 20), range(21, 28)], cycleStartDate: day, direction: 'forward' } : null },
      pages: [
        ...memorized,
        { ...memorized[0], pageNumber: 604, status: 'in_progress', verses: [114001, 114002, 114003, 114004, 114005, 114006] },
      ],
    });
  };

  // The day `n` from today as the sheet says it ("Thursday 14 January", "Thu 14 Jan": no comma, as dates are everywhere else).
  const inDays = (n: number, length: 'long' | 'short' = 'long') =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + n).toLocaleDateString('en-GB', { weekday: length, day: 'numeric', month: length }).replace(',', '');
  // An action runs once the menu has gone (iOS: the modal's dismissal).
  const choose = async (key: string) => {
    fireEvent.press(screen.getByTestId(`sheet-action-${key}`));
    await act(async () => {
      screen.UNSAFE_getAllByType(Modal).find((m) => m.props.visible)?.props.onDismiss?.();
    });
  };
  const openAdd = async () => {
    fireEvent.press(screen.getByTestId('plan-not-in-plan'));
    await act(async () => {});
  };
  const save = async () => {
    fireEvent.press(screen.getByText('Save'));
    await act(async () => {});
    return (mockApp.saveUser as jest.Mock).mock.calls[0][0] as User;
  };
  const tomorrow = (() => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  it('[MEM-6] an account that isn’t a tester sees them, named by their surahs and pages; each way says the day, the size and tomorrow', async () => {
    withPlan();
    await mount(<PlanEditScreen />);
    expect(screen.getByText('Not in your plan')).toBeTruthy();
    expect(screen.getByText(/Al.Baqarah.* and An.Nas/)).toBeTruthy();
    expect(within(screen.getByTestId('plan-not-in-plan')).getByText('3 pages')).toBeTruthy();
    await openAdd();
    // 29, 30 and 604 belong after 28, the plan's last page, in two days: 11 of its 13 pages with tomorrow's own 10 is 13.
    expect(screen.getByText('With the pages around them')).toBeTruthy();
    expect(screen.getByText(`8 pages, then 11 pages\nIn your revision from ${inDays(2)}\nAlso tomorrow, once: 13 pages that day`)).toBeTruthy();
    expect(screen.getByText(`The cycle becomes 4 days\nIn your revision from ${inDays(3)}\nAlso tomorrow, once: 13 pages that day`)).toBeTruthy();
    // Joining would make the biggest day of the plan (11 of 10): the new day is first.
    expect(screen.getAllByTestId(/^sheet-action-/).map((a) => a.props.testID)).toEqual(['sheet-action-own', 'sheet-action-join']);
  });

  it('[MEM-6] with the pages around them: they join that day, and tomorrow has them too, once', async () => {
    withPlan();
    await mount(<PlanEditScreen />);
    await openAdd();
    await choose('join');
    // In the plan now (not saved yet): the section goes, Save comes on, and the switch is there, on.
    expect(screen.queryByText('Not in your plan')).toBeNull();
    expect(screen.getByTestId('plan-dirty')).toBeTruthy();
    expect(within(screen.getByTestId('plan-added')).getByText(`3 pages · In your revision from ${inDays(2)}`)).toBeTruthy();
    expect(screen.getByText('Once, before tomorrow’s own pages. Tomorrow is 13 pages.')).toBeTruthy();
    // Your days agree: tomorrow's own 10, and these once.
    expect(screen.getByTestId('day-note-1')).toHaveTextContent('· +3 once');
    expect(screen.getByTestId('day-item-1').props.accessibilityLabel).toMatch(/10 pages, \+3 once$/);
    expect(screen.queryByTestId('day-note-0')).toBeNull();
    expect(screen.queryByTestId('day-note-2')).toBeNull();
    const saved = await save();
    expect(saved.customPlan?.days).toEqual([range(1, 10), range(11, 20), [...range(21, 30), 604]]);
    expect(saved.carryOver).toMatchObject({ day: tomorrow, pages: [29, 30, 604], source: 'insights' });
  });

  it('[MEM-6] the switch off: tomorrow stays as it was, and only the plan is saved', async () => {
    withPlan();
    await mount(<PlanEditScreen />);
    await openAdd();
    await choose('own');
    expect(within(screen.getByTestId('plan-hero')).getByText('Every page comes round every 4 days')).toBeTruthy();
    fireEvent(screen.getByTestId('plan-tomorrow-too'), 'valueChange', false);
    expect(screen.getByText('Tomorrow stays at 10 pages.')).toBeTruthy();
    expect(screen.queryByTestId('day-note-1')).toBeNull();
    const saved = await save();
    expect(saved.customPlan?.days).toEqual([range(1, 10), range(11, 20), range(21, 28), [29, 30, 604]]);
    expect(saved.carryOver ?? null).toBeNull();
  });

  it('[MEM-6] a rest day tomorrow says so, on and off', async () => {
    withPlan();
    (mockApp.user as User).customPlan!.days = [range(1, 10), [], range(11, 28)];
    await mount(<PlanEditScreen />);
    await openAdd();
    expect(screen.getAllByText(/Also tomorrow, once, though it’s a rest day: 3 pages$/)).toHaveLength(2);
    await choose('join');
    expect(screen.getByText('Once. Tomorrow is a rest day; with this it has 3 pages.')).toBeTruthy();
    expect(screen.getByTestId('day-item-1')).toHaveTextContent(/Rest Day.*Nothing scheduled · \+3 once$/);
    fireEvent(screen.getByTestId('plan-tomorrow-too'), 'valueChange', false);
    expect(screen.getByText('Tomorrow stays a rest day.')).toBeTruthy();
  });

  it('[MEM-6] pages that come up tomorrow anyway have no switch', async () => {
    withPlan();
    (mockApp.user as User).customPlan!.days = [range(1, 10), range(11, 28)];
    await mount(<PlanEditScreen />);
    await openAdd();
    expect(screen.getByText('18 pages, then 21 pages\nIn your revision from tomorrow')).toBeTruthy();
    await choose('join');
    expect(screen.queryByTestId('plan-tomorrow-too')).toBeNull();
    expect((await save()).carryOver ?? null).toBeNull();
  });

  it('[MEM-6] pages that belong inside today’s day: one choice, from its next turn, and today is saved as it was', async () => {
    withPlan();
    (mockApp.user as User).customPlan!.days = [[...range(1, 5), ...range(8, 10)], range(11, 30), [604]];
    await mount(<PlanEditScreen />);
    await openAdd();
    expect(screen.getAllByTestId(/^sheet-action-/).map((a) => a.props.testID)).toEqual(['sheet-action-join']);
    expect(screen.getByText(`8 pages, then 10 pages\nIn your revision from ${inDays(3)}\nAlso tomorrow, once: 22 pages that day`)).toBeTruthy();
    await choose('join');
    // Today's row holds the plan's ten: two of them wait for its next turn.
    expect(screen.getByTestId('day-note-0')).toHaveTextContent(`· 2 of them from ${inDays(3, 'short')}`);
    expect(screen.getByTestId('day-note-1')).toHaveTextContent('· +2 once');
    const saved = await save();
    expect(saved.customPlan?.days[0]).toEqual(range(1, 10));
    expect(saved.carryOver).toMatchObject({ day, pages: [...range(1, 5), ...range(8, 10)], skip: 10, next: { day: tomorrow, pages: [6, 7] } });
  });

  it('[MEM-6] one page: “it”, not “them”', async () => {
    withPlan();
    (mockApp.user as User).customPlan!.days = [range(1, 10), range(11, 20), range(21, 30)];
    await mount(<PlanEditScreen />);
    await openAdd();
    expect(screen.getByText('With the pages around it')).toBeTruthy();
    await choose('own');
    expect(screen.getByText('Also revise it tomorrow')).toBeTruthy();
  });

  it('[MEM-6] too many pages for one new day: it says how many', async () => {
    withPlan();
    (mockApp.user as User).customPlan!.days = [range(1, 10), range(11, 15)];
    await mount(<PlanEditScreen />);
    await openAdd();
    expect(screen.getByText('As 2 new days')).toBeTruthy();
    expect(screen.getByText(/^The cycle becomes 4 days/)).toBeTruthy();
  });

  it('[MEM-6] a date and a count are never cut by the end of a line', async () => {
    withPlan();
    await mount(<PlanEditScreen />);
    await openAdd();
    expect(screen.getByText(/^Al.Baqarah.* · 3 pages$/).props.children).toMatch(/3\u00a0pages$/);
    await choose('join');
    expect(screen.getByText(/ · In your revision from /).props.children).toContain(inDays(2).replace(/ /g, '\u00a0'));
  });

  it('[MEM-5] [MEM-6] opened from Activity, Add is open for that day’s pages alone', async () => {
    withPlan();
    mockRoute.params = { add: [29, 30] };
    await mount(<PlanEditScreen />);
    expect(screen.getByText('Add to your plan')).toBeTruthy();
    expect(screen.getByText(/^Al.Baqarah.* · 2 pages$/)).toBeTruthy();
    expect(mockNavigation.setParams).toHaveBeenCalledWith({ add: undefined });
    await choose('join');
    // The others still wait under "Not in your plan".
    expect(within(screen.getByTestId('plan-not-in-plan')).getByText('1 page')).toBeTruthy();
    expect((await save()).customPlan?.days[2]).toEqual(range(21, 30));
  });

  it('[MEM-6] not on the automatic schedule, which holds every memorized page', async () => {
    withPlan(false);
    await mount(<PlanEditScreen />);
    expect(screen.queryByText('Not in your plan')).toBeNull();
  });
});
