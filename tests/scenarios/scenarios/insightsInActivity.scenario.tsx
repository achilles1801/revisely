// Insights in Activity (ACT-12) as 1.0.5 ships them: the one tab's sections (ACT-35). Weak spots reads the pages' ratings,
// which only Smart Tracking writes. Without it, Weak spots has no row and its page is only a line that turns it on (no Ask,
// no "See all"); with it, its row says the pages weak now and its page ends in "See all pages by strength", the old Insights
// tab's Browse as a screen of its own.
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { InsightsView, type InsightsData } from '../../../src/components/activity/InsightsView';
import { plainText } from '../../../src/lib/passages';

jest.mock('../../../src/context/ThemeContext', () => ({
  useTheme: () => ({ palette: new Proxy({}, { get: () => '#000000' }), theme: new Proxy({}, { get: () => '#000000' }), isDark: false }),
}));
jest.mock('../../../src/lib/revo/open', () => ({ openRevo: jest.fn() }));

const TODAY = '2026-11-03';
function data(smartTracking: boolean): InsightsData {
  return {
    today: TODAY,
    // Al-Hashr's 546–547 rated weak, 550 strong.
    memorized: new Set([546, 547, 550]),
    learning: new Set(),
    rating: (p) => (p === 550 ? 4 : 2),
    ratedWeak: new Map(),
    revised: [],
    read: [],
    memorizations: [],
    capacity: 20,
    revo: true,
    smartTracking,
  };
}

/** The one tab's rows, or a section's own page (`alone`). */
function open(smartTracking: boolean, page?: 'weak') {
  const onSeeAllPages = jest.fn();
  const onTurnOnSmartTracking = jest.fn();
  const onOpenSection = jest.fn();
  const view = render(
    <NavigationContainer>
      <InsightsView
        data={data(smartTracking)}
        onReviseTomorrow={jest.fn()}
        onPlanIt={jest.fn()}
        onOpenPage={jest.fn()}
        onSeeAllPages={onSeeAllPages}
        onTurnOnSmartTracking={onTurnOnSmartTracking}
        {...(page ? { sections: { order: [page], hidden: [] }, alone: true } : { mode: 'rows' as const, onOpenSection })}
      />
    </NavigationContainer>,
  );
  return { ...view, onSeeAllPages, onTurnOnSmartTracking, onOpenSection };
}

describe('Insights in Activity', () => {
  it('[ACT-12] [ACT-35] without Smart Tracking: no Weak spots row; its page is a line that turns it on, with no Ask and no "See all"', () => {
    const rows = open(false);
    expect(rows.getByTestId('insights-row-coverage')).toBeTruthy();
    expect(rows.queryByTestId('insights-row-weak')).toBeNull();
    expect(rows.queryByText('Weak spots')).toBeNull();
    // Nothing of Weak spots is to come without ratings: no "the others show later" line for it.
    expect(rows.queryByTestId('insights-rows-later')).toBeNull();
    rows.unmount();

    const { queryByText, queryByTestId, getByRole, onTurnOnSmartTracking } = open(false, 'weak');
    expect(queryByTestId('weak-spot-546')).toBeNull();
    expect(queryByTestId('insights-weak-figure')).toBeNull();
    expect(queryByText(/Al-Hashr/, { normalizer: plainText })).toBeNull();
    expect(queryByTestId('insights-ask-revo')).toBeNull();
    expect(queryByTestId('insights-see-all-pages')).toBeNull();
    fireEvent.press(getByRole('link', { name: 'Turn on Smart Tracking to see your weak spots' }));
    expect(onTurnOnSmartTracking).toHaveBeenCalledTimes(1);
  });

  it('[ACT-12] [ACT-39] with Smart Tracking: Weak spots’ row says the weak pages, and its page ends in "See all pages by strength"', () => {
    const rows = open(true);
    expect(rows.getByTestId('insights-row-weak-name').props.children).toBe('Weak spots');
    expect(rows.getByTestId('insights-row-weak-number').props.children).toBe('2');
    fireEvent.press(rows.getByTestId('insights-row-weak'));
    expect(rows.onOpenSection).toHaveBeenCalledWith('weak');
    rows.unmount();

    const { getByText, getByTestId, queryByTestId, onSeeAllPages } = open(true, 'weak');
    expect(getByTestId('insights-weak-figure')).toBeTruthy();
    expect(getByTestId('insights-ask-revo')).toBeTruthy();
    expect(queryByTestId('insights-smart-tracking')).toBeNull();
    fireEvent.press(getByText('See all pages by strength'));
    expect(onSeeAllPages).toHaveBeenCalledTimes(1);
  });
});
