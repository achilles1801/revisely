// [ACT-35] A section page puts its range chip where the name keeps room (lib/activitySections sectionBar): in the bar at
// the default text size, at the top of the page with the largest. The rule's widths are measured in sectionBar.test.ts.

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../../../context/ThemeContext';
import ActivitySectionScreen from '../ActivitySectionScreen';

// Weak spots: a section with a range (Memorization's page, the timeline from 1.0.5, has none).
let mockSection = 'weak';
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: mockNavigate }),
  useRoute: () => ({ params: { section: mockSection } }),
}));
let mockProps: { onStartToday?: () => void; finding?: boolean; onFound?: () => void } = {};
jest.mock('../../../context/AppContext', () => ({ useApp: () => ({ user: { id: 'u1' }, pages: [] }) }));
jest.mock('../../../components/activity/ActivityBlocksViews', () => ({ ActivityBlocksViews: (props: typeof mockProps) => ((mockProps = props), null) }));
jest.mock('../../../components/help/HelpButton', () => ({ HelpButton: () => null }));
jest.mock('../../../navigation/TabBar', () => ({ useTabBarFootprint: () => 0 }));
jest.mock('../../../lib/revo/presence', () => ({ useRevoFootprint: () => 0 }));
jest.mock('../useInsightsActions', () => ({ useInsightsActions: () => ({ props: {}, toast: null }) }));

// As ConsistencyPage.test: useWindowDimensions reads Dimensions.get (Jest's own is 750 pt wide at text ×2).
let dims: jest.SpyInstance | null = null;
function at(width: number, fontScale: number) {
  dims?.mockRestore();
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 3, fontScale });
}
afterEach(() => {
  dims?.mockRestore();
  dims = null;
});

const METRICS = { frame: { x: 0, y: 0, width: 375, height: 667 }, insets: { top: 20, left: 0, right: 0, bottom: 0 } };
const open = () =>
  render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ThemeProvider>
        <ActivitySectionScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );

it('[ACT-35] the range chip is in the bar at the default text size, even on an SE', async () => {
  at(375, 1);
  open();
  expect(await screen.findByTestId('section-range')).toBeTruthy();
  expect(screen.queryByTestId('section-range-row')).toBeNull();
});

it('[ACT-35] with the largest text the range chip goes to the top of the page, so the name keeps the bar uncut', async () => {
  at(375, 3.12);
  open();
  expect(await screen.findByTestId('section-range-row')).toBeTruthy();
  expect(screen.getByTestId('section-range')).toBeTruthy();
});

describe('[ACT-60] Coverage’s page, the shelf', () => {
  beforeEach(() => {
    mockSection = 'coverage';
    mockNavigate.mockClear();
  });
  afterEach(() => {
    mockSection = 'weak';
  });

  it.each([
    [375, 1],
    [375, 3.12],
    [440, 1],
  ])('has no range on a %s pt screen at text ×%s: the list in its place opens every juz, longest waiting first', async (width, scale) => {
    at(width, scale);
    open();
    const list = await screen.findByTestId('shelf-list');
    expect(screen.queryByTestId('section-range')).toBeNull();
    expect(screen.queryByTestId('section-range-row')).toBeNull();
    expect(list.props.accessibilityLabel).toBe('Every juz and its date');
    fireEvent.press(list);
    expect(mockNavigate).toHaveBeenCalledWith('LastRevised', { sort: 'waiting', view: 'juz' });
  });

  it('[ACT-61] the magnifier beside it opens the page’s sheet, and the page closes it', async () => {
    at(375, 1);
    open();
    expect(mockProps.finding).toBe(false);
    fireEvent.press(await screen.findByTestId('shelf-find'));
    expect(mockProps.finding).toBe(true);
    act(() => mockProps.onFound!());
    expect(mockProps.finding).toBe(false);
  });

  it('Start with today’s pages opens today’s session', async () => {
    at(375, 1);
    open();
    await screen.findByTestId('shelf-list');
    mockProps.onStartToday!();
    expect(mockNavigate).toHaveBeenCalledWith('ActiveRevision');
  });
});
