// Activity's sections, arranged by the user (ACT-29). Majd, Nov 16 2026: "all these 'sections' on activity should be
// configurable so users can pick what they want to see and should be able to drag and move them around". As 1.0.5 ships
// them: the one tab's rows (ACT-35), Edit sections the list's last row; the week and the day stay first.
import React from 'react';
import { Modal } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { ActivityBlocksViews } from '../../../src/components/activity/ActivityBlocksViews';
import { loadActivitySections } from '../../../src/lib/activitySections';

const TODAY = '2026-11-05';
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated/mock'),
  useFrameCallback: () => ({ setActive: jest.fn(), isActive: false, callbackId: -1 }),
}));
jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ palette: new Proxy({}, { get: (_t, k) => (k === 'heat' || k === 'heatInk' ? ['#000000', '#000000', '#000000', '#000000', '#000000'] : '#000000') }), theme: new Proxy({}, { get: () => '#000000' }), isDark: false }),
}));
// A tester (previewTester) with Juz 30 memorized, Smart Tracking on, its first two pages rated weak (so Weak spots has a row);
// another account per test where it matters.
let mockUser: Record<string, unknown> = {};
jest.mock('../../../src/context/AppContext', () => ({
  useApp: () => ({
    pages: Array.from({ length: 23 }, (_, i) => ({ pageNumber: 582 + i, status: 'memorized', weaknessRating: i < 2 ? 2 : 4, lastRevisedDate: null, skipCount: 0 })),
    user: mockUser,
    logs: [],
  }),
}));
// Revised every day for 66 days, 20 minutes each: every Insights section has something to show, Pace included.
function mockRevisions() {
  const out = [];
  for (let k = 0; k < 66; k++) {
    const day = new Date(Date.parse('2026-11-05T00:00:00Z') - k * 86_400_000).toISOString().slice(0, 10);
    const pages = Array.from({ length: 10 }, (_, i) => 582 + i);
    out.push({ id: day, day, countsFor: day, pages, skipped: [], assigned: pages, minutes: 20, occurredAt: Date.parse(`${day}T06:00:00`) });
  }
  return out;
}
jest.mock('../../../src/services/firestoreService', () => ({
  getActivityItemsBetween: jest.fn(async () => ({ revisions: mockRevisions(), memorized: [{ day: '2026-11-02', pages: [604] }], reads: [] })),
  getMemorizationsBetween: jest.fn(async () => [{ day: '2026-10-01', pages: [604] }]),
}));
jest.mock('../../../src/lib/recordings', () => ({
  ...jest.requireActual('../../../src/lib/recordings'),
  listRecordings: jest.fn(() => Promise.resolve([])),
  onRecordingsChanged: jest.fn(() => () => undefined),
}));
jest.mock('../../../src/lib/revo/open', () => ({ openRevo: jest.fn() }));
jest.mock('../../../src/lib/revo/useRevoContext', () => ({ useRevoContext: () => ({ sources: () => null }) }));
jest.mock('../../../src/components/activity/useActivityReload', () => {
  const mockReact = jest.requireActual('react');
  return { useActivityReload: (load: () => void) => mockReact.useEffect(() => { load(); }, [load]) };
});
/** What the tree search needs of a node. */
type Node = { type: unknown; props: { testID?: string } };

const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };

const TESTER = { id: 'tester-1', previewTester: true, smartTrackingEnabled: true, createdAt: '2026-09-01T12:00:00.000Z' };

// The one tab's rows (ACT-35). Consistency went (ACT-71) and Gaps is in Coverage's page (ACT-60): neither has a row.
const ROW_IDS: Record<string, string> = {
  'insights-row-coverage': 'coverage',
  'insights-row-consistency': 'consistency',
  'insights-row-gaps': 'gaps',
  'insights-row-weak': 'weak',
  'insights-row-recitation': 'recitation',
  'insights-row-memorization': 'memorization',
  'insights-row-pace': 'pace',
};
const USUAL = ['coverage', 'weak', 'memorization', 'pace'];

/** The section rows on screen, top to bottom (host views only: a component and its view share a testID). */
function order(): string[] {
  return screen.UNSAFE_root.findAll((n: Node) => typeof n.type === 'string' && ROW_IDS[n.props.testID ?? ''] != null).map((n: Node) => ROW_IDS[n.props.testID ?? '']);
}

/** The rows once the items are in: until then a row has its name alone, and Pace and Weak spots may not have come. */
const rowsAre = (expected: string[]) => waitFor(() => expect(order()).toEqual(expected));

function open(user: Record<string, unknown> = TESTER) {
  mockUser = user;
  return render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ActivityBlocksViews
        today={TODAY}
        noteDays={new Set()}
        onOpenDay={jest.fn()}
        onReviseTomorrow={jest.fn()}
        onPlanIt={jest.fn()}
        onOpenPage={jest.fn()}
        onTurnOnSmartTracking={jest.fn()}
        onOpenSection={jest.fn()}
        onOpenMonth={jest.fn()}
      />
    </SafeAreaProvider>,
  );
}

const sheetGone = () =>
  act(() => {
    screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });

async function edit() {
  fireEvent.press(screen.getByTestId('activity-edit-sections'));
  await screen.findByTestId('sections-done');
}

async function done() {
  fireEvent.press(screen.getByTestId('sections-done'));
  sheetGone();
}

/** A tap on a section's row flips its switch. */
const tapRow = (id: string) =>
  act(() => {
    fireGestureHandler(getByGestureTestId(`sections-tap-${id}`), [{ state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END }]);
  });

/** The hairline under a row (the list's last row has none). */
const hairline = (id: string) => StyleSheet.flatten(screen.getByTestId(`insights-row-${id}`).props.style)?.borderBottomWidth ?? 0;

const stored = async (uid = TESTER.id) => JSON.parse((await AsyncStorage.getItem(`@revisely_activity_sections:v1:${uid}`)) ?? 'null');

describe('Activity’s sections', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await act(async () => {
      await loadActivitySections(null);
    });
  });
  afterEach(async () => {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
  });

  it('[ACT-29] [ACT-35] at first the rows are in the usual order, under the week and the day, and Edit sections is the list’s last row', async () => {
    open();
    await rowsAre(USUAL);
    expect(screen.getByTestId('activity-edit-sections')).toBeTruthy();
    // The week and the day come first, then the list; Edit sections after its rows.
    const tops = screen.UNSAFE_root.findAll(
      (n: Node) => typeof n.type === 'string' && ['calendar-strip', 'activity-sections-list', 'insights-row-pace', 'activity-edit-sections'].includes(n.props.testID ?? ''),
    );
    expect(tops.map((n: Node) => n.props.testID)).toEqual(['calendar-strip', 'activity-sections-list', 'insights-row-pace', 'activity-edit-sections']);
  });

  it('[ACT-29] a switch hides a section at once, and it stays hidden for the account on this phone', async () => {
    const first = open();
    await rowsAre(USUAL);
    await edit();
    expect(screen.getByTestId('sections-sheet-insights')).toBeTruthy();
    tapRow('memorization');
    await done();
    expect(order()).toEqual(['coverage', 'weak', 'pace']);
    expect((await stored()).insights.hidden).toEqual(['memorization']);
    // Opened again: still hidden.
    first.unmount();
    open();
    await rowsAre(['coverage', 'weak', 'pace']);
    // Turned back on, it comes back in its place.
    await edit();
    tapRow('memorization');
    await done();
    await rowsAre(USUAL);
  });

  it('[ACT-29] holding a section and dragging it moves it; the last row shown has no hairline under it', async () => {
    open();
    await rowsAre(USUAL);
    expect(hairline('pace')).toBe(0);
    await edit();
    // Coverage (row 0) dragged two rows down (rows are 52 tall before they are measured).
    act(() => {
      fireGestureHandler(getByGestureTestId('sections-drag-coverage'), [
        { state: State.BEGAN },
        { state: State.ACTIVE, translationY: 0, absoluteY: 300 },
        { state: State.ACTIVE, translationY: 114, absoluteY: 414 },
        { state: State.END, translationY: 114, absoluteY: 414 },
      ]);
    });
    await done();
    expect(order()).toEqual(['weak', 'memorization', 'coverage', 'pace']);
    // Consistency, Gaps and Recitation keep their slots in what is stored, though the tab has no row for them.
    expect((await stored()).insights.order).toEqual(['consistency', 'gaps', 'weak', 'recitation', 'memorization', 'coverage', 'pace']);
    expect(hairline('coverage')).toBeGreaterThan(0);
    expect(hairline('pace')).toBe(0);
  });

  it('[ACT-29] VoiceOver moves a section with Move up and Move down', async () => {
    open();
    await rowsAre(USUAL);
    await edit();
    const row = (id: string) => screen.getByTestId(`sections-item-${id}`);
    expect(row('coverage').props.accessibilityLabel).toBe('Coverage');
    expect(row('coverage').props.accessibilityRole).toBe('switch');
    expect(row('coverage').props.accessibilityState).toEqual({ checked: true });
    expect(row('coverage').props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['activate', 'moveDown']);
    // Four rows: no Recitation for an account without a take, and neither Gaps nor Consistency on the one tab (ACT-60, ACT-71).
    expect(screen.queryByTestId('sections-item-gaps')).toBeNull();
    expect(screen.queryByTestId('sections-item-consistency')).toBeNull();
    expect(screen.queryByTestId('sections-item-recitation')).toBeNull();
    expect(row('pace').props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['activate', 'moveUp']);
    fireEvent(row('pace'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
    fireEvent(row('coverage'), 'accessibilityAction', { nativeEvent: { actionName: 'moveDown' } });
    // Activate turns a section off, as a tap on its row does: Weak spots, now first.
    fireEvent(row('weak'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    expect(row('weak').props.accessibilityState).toEqual({ checked: false });
    expect(row('weak').props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(['activate', 'moveDown']);
    await done();
    expect(order()).toEqual(['coverage', 'pace', 'memorization']);
  });

  it('[ACT-29] [ACT-35] the week and the day are not sections: always shown and first, with no editor of their own', async () => {
    open();
    await rowsAre(USUAL);
    expect(screen.getByTestId('calendar-strip')).toBeTruthy();
    expect(screen.getAllByTestId('activity-edit-sections')).toHaveLength(1);
    await edit();
    expect(screen.queryByTestId('sections-sheet-overview')).toBeNull();
    for (const id of ['totals', 'calendar', 'key', 'day']) expect(screen.queryByTestId(`sections-item-${id}`)).toBeNull();
    await done();
  });

  it('[ACT-29] every section hidden: one line, and the way back', async () => {
    open();
    await rowsAre(USUAL);
    await edit();
    for (const id of USUAL) tapRow(id);
    await done();
    expect(order()).toEqual([]);
    expect(screen.getByText('Every section is hidden.')).toBeTruthy();
    // Not "the others show once they have something to say": none is waiting.
    expect(screen.queryByTestId('insights-rows-later')).toBeNull();
    // The week and the day stay.
    expect(screen.getByTestId('calendar-strip')).toBeTruthy();
    fireEvent.press(screen.getByTestId('insights-edit-sections'));
    await screen.findByTestId('sections-done');
    fireEvent.press(screen.getByTestId('sections-reset'));
    await done();
    await rowsAre(USUAL);
  });

  it('[ACT-29] per account: another account on this phone has the usual layout', async () => {
    await AsyncStorage.setItem(
      `@revisely_activity_sections:v1:${TESTER.id}`,
      JSON.stringify({ insights: { order: ['pace', 'coverage'], hidden: ['weak'] } }),
    );
    const first = open();
    await rowsAre(['pace', 'coverage', 'memorization']);
    first.unmount();
    open({ ...TESTER, id: 'tester-2' });
    await rowsAre(USUAL);
  });

  it('[ACT-29] [ACT-35] with Smart Tracking off Weak spots has no row, and the editor says why', async () => {
    open({ ...TESTER, smartTrackingEnabled: false });
    await rowsAre(['coverage', 'memorization', 'pace']);
    // No ratings, so nothing for Weak spots to come: no "the others show later" line.
    expect(screen.queryByTestId('insights-rows-later')).toBeNull();
    await edit();
    expect(screen.getByText('Smart Tracking is off')).toBeTruthy();
    // No Recitation row for an account without a take.
    expect(screen.queryByTestId('sections-row-recitation')).toBeNull();
    await done();
  });

  it('[ACT-29] [ACT-60] [ACT-71] a layout saved with Gaps and Consistency first keeps them stored, and the tab shows neither', async () => {
    // A layout saved before Gaps came: it comes in after Consistency, kept for its slot.
    await AsyncStorage.setItem(
      `@revisely_activity_sections:v1:${TESTER.id}`,
      JSON.stringify({ insights: { order: ['consistency', 'coverage', 'weak', 'recitation', 'memorization', 'pace'], hidden: [] } }),
    );
    open();
    await rowsAre(USUAL);
    expect(hairline('pace')).toBe(0);
    await edit();
    expect(screen.queryByTestId('sections-item-gaps')).toBeNull();
    expect(screen.queryByTestId('sections-item-consistency')).toBeNull();
    // Pace up a place: the stored order moves it past Memorization, Consistency and Gaps untouched.
    fireEvent(screen.getByTestId('sections-item-pace'), 'accessibilityAction', { nativeEvent: { actionName: 'moveUp' } });
    await done();
    await rowsAre(['coverage', 'weak', 'pace', 'memorization']);
    expect((await stored()).insights).toEqual({ order: ['consistency', 'gaps', 'coverage', 'weak', 'recitation', 'pace', 'memorization'], hidden: [] });
  });

  it('[ACT-29] every signed-in account has Edit sections and its own layout, testers or not (the mistake detection release)', async () => {
    const plain = { ...TESTER, id: 'plain-1', previewTester: false };
    await AsyncStorage.setItem('@revisely_activity_sections:v1:plain-1', JSON.stringify({ insights: { order: ['pace'], hidden: ['coverage'] } }));
    open(plain);
    // Its own layout from this phone: Coverage hidden as it stored, the rest shown (those it never stored come in where the
    // usual order puts them, before Pace).
    await rowsAre(['weak', 'memorization', 'pace']);
    expect(screen.getByTestId('activity-edit-sections')).toBeTruthy();
  });
});
