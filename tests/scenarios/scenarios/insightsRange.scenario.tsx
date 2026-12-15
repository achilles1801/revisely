// Insights' range (ACT-22; mocks i1 and i2). Majd, Nov 7 2026: "why is insights restricted to just the
// last 30 days?" One range for the whole tab, kept on the phone. As 1.0.5 ships it: a chip on the one Activity tab's
// sections' list (ACT-35), and what Activity reads follows it.
import React from 'react';
import { Modal } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { resetInsightsRangeForTests } from '../../../src/components/activity/InsightsRangeChip';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityBlocksViews } from '../../../src/components/activity/ActivityBlocksViews';
import * as firestoreService from '../../../src/services/firestoreService';

const TODAY = '2026-11-05';
jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ palette: new Proxy({}, { get: (_t, k) => (k === 'heat' || k === 'heatInk' ? ['#000000', '#000000', '#000000', '#000000', '#000000'] : '#000000') }), theme: new Proxy({}, { get: () => '#000000' }), isDark: false }),
}));
// Juz 30 memorized (pages 582–604); the account started on 1 September.
jest.mock('../../../src/context/AppContext', () => ({
  useApp: () => ({
    pages: Array.from({ length: 23 }, (_, i) => ({ pageNumber: 582 + i, status: 'memorized', weaknessRating: 4, lastRevisedDate: null, skipCount: 0 })),
    user: { smartTrackingEnabled: false, createdAt: '2026-09-01T12:00:00.000Z' },
    logs: [],
  }),
}));
// Revised every day but Saturdays: Juz 30's first 10 pages each day; all of it once, 60 days ago.
function mockRevisions() {
  const out = [];
  for (let k = 0; k < 66; k++) {
    const d = new Date(Date.parse('2026-11-05T00:00:00Z') - k * 86_400_000);
    if (d.getUTCDay() === 6) continue;
    const day = d.toISOString().slice(0, 10);
    const pages = k === 60 ? Array.from({ length: 23 }, (_, i) => 582 + i) : Array.from({ length: 10 }, (_, i) => 582 + i);
    out.push({ id: day, day, countsFor: day, pages, skipped: [], assigned: pages, minutes: 20, occurredAt: Date.parse(`${day}T06:00:00`) });
  }
  return out;
}
jest.mock('../../../src/services/firestoreService', () => ({
  getActivityItemsBetween: jest.fn(async () => ({ revisions: mockRevisions(), memorized: [], reads: [] })),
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
const METRICS = { frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 59, left: 0, right: 0, bottom: 34 } };

function open() {
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ActivityBlocksViews today={TODAY} noteDays={new Set()} onOpenDay={jest.fn()} onReviseTomorrow={jest.fn()} onPlanIt={jest.fn()} onOpenPage={jest.fn()} />
    </SafeAreaProvider>,
  );
}

const sheetGone = () =>
  act(() => {
    screen.UNSAFE_getAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });

async function choose(label: string) {
  fireEvent.press(screen.getByTestId('insights-range'));
  fireEvent.press(await screen.findByText(label));
  sheetGone();
}

describe('Insights’ range', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    // The range is one store for all of Activity (InsightsRangeChip): a fresh launch for each test.
    resetInsightsRangeForTests();
    (firestoreService.getActivityItemsBetween as jest.Mock).mockClear();
  });
  // A sheet's closing animation ends on a timer: let it end while the test's world still stands.
  afterEach(async () => {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
    });
  });

  /** The earliest day Activity asked the server for, after the range was chosen. */
  const readFrom = () => (firestoreService.getActivityItemsBetween as jest.Mock).mock.calls.map((c) => c[0] as string).sort()[0];

  it('[ACT-22] [ACT-35] a chip on the sections’ list, 30 days at first; it offers 7 days, 30 days, 3 months and All time, since the account’s first day', async () => {
    open();
    expect(await screen.findByTestId('insights-range')).toBeTruthy();
    // On the list, beside "Your revision"; no Overview | Insights switch, and Coverage has no window of its own.
    expect(screen.queryByTestId('pill-insights')).toBeNull();
    expect(screen.getByLabelText('Insights for 30 days')).toBeTruthy();
    expect(screen.queryByTestId('coverage-window')).toBeNull();
    fireEvent.press(screen.getByTestId('insights-range'));
    expect(await screen.findByText('Insights for')).toBeTruthy();
    for (const key of ['7', '30', '90', 'all']) expect(screen.getByTestId(`sheet-action-range-${key}`)).toBeTruthy();
    expect(screen.getByText('Since 1 September')).toBeTruthy();
  });

  it('[ACT-22] 3 months: the chip says so, Activity reads three months and the three before (Pace compares them), kept on the phone', async () => {
    open();
    await screen.findByTestId('insights-range');
    await choose('3 months');
    expect(await screen.findByLabelText('Insights for 3 months')).toBeTruthy();
    await waitFor(() => expect(readFrom() <= '2026-05-09').toBe(true));
    expect((firestoreService.getActivityItemsBetween as jest.Mock).mock.calls.map((c) => c[0])).toContain('2026-05-09');
    expect(await AsyncStorage.getItem('activity.insightsRange')).toBe('90');
  });

  it('[ACT-22] 7 days kept on the phone: the next launch opens on it', async () => {
    await AsyncStorage.setItem('activity.insightsRange', '7');
    open();
    expect(await screen.findByLabelText('Insights for 7 days')).toBeTruthy();
  });

  it('[ACT-22] All time: since the account’s first day, read from that day', async () => {
    open();
    await screen.findByTestId('insights-range');
    fireEvent.press(screen.getByTestId('insights-range'));
    expect(await screen.findByText('Since 1 September')).toBeTruthy();
    fireEvent.press(screen.getByText('All time'));
    sheetGone();
    expect(await screen.findByLabelText(/^Insights for all time/i)).toBeTruthy();
    // Read from the account's first day (90 days at least).
    await waitFor(() => expect(readFrom() <= '2026-09-01').toBe(true));
    expect(await AsyncStorage.getItem('activity.insightsRange')).toBe('all');
  });
});
