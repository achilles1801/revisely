// Revo's context is built when a screen shows it or asks for it (BEHAVIOUR.md TAB-9). Home's host and a juz's sheet only
// hand Revo something when it is asked, so they pass { context: false }: nothing is built until build() is called.
// Until Dec 20 2026 every one of them built the whole context on each change to the account (150 ms of each opening of
// the Juz sheet on CI's Android emulator).
import React from 'react';
import { render } from '@testing-library/react-native';

const mockUser = { id: 'u1' };
const mockApp = { user: mockUser, pages: [] as unknown[], logs: [] as unknown[] };
jest.mock('../../../context/AppContext', () => ({ useApp: () => mockApp }));
jest.mock('../../../hooks/useRevisionDay', () => ({ useRevisionDay: () => ({ day: '2026-12-18', date: new Date(2026, 11, 18) }) }));
jest.mock('../../activityHistory', () => ({ useSharedActivityHistory: () => [] }));
jest.mock('../../algorithm', () => ({ generateDailyAssignment: () => ({ pages: [] }) }));
jest.mock('../../insightsGaps', () => ({ gapsInsightsEnabled: () => false }));
jest.mock('../../quranData', () => ({ getQuranData: () => ({}) }));
jest.mock('../../todaySnapshot', () => ({ todaySnapshot: () => ({ snapshot: true }) }));
jest.mock('../../recite/quranWords', () => ({ getQuranWords: () => null, loadQuranWords: async () => null }));
jest.mock('../../reciteLive/availability', () => ({ reciteLiveForAccount: () => false }));
jest.mock('../../reciteMemory/store', () => ({ useMemoryRecords: () => [] }));
jest.mock('../../ramadanTheme', () => ({ useRamadanTheme: () => false }));
jest.mock('../../offline/queue', () => ({ withPendingReadings: (list: unknown) => list }));
jest.mock('../../../services/firestoreService', () => ({}));
jest.mock('../release', () => ({ revoPatternsOn: () => false, revoReciteOn: () => false }));
jest.mock('../greeting', () => ({ greetingExtrasFor: jest.fn(() => ({ done: 0 })) }));
jest.mock('../context', () => ({ buildRevoContext: jest.fn(() => ({ built: true })) }));

import { useRevoContext } from '../useRevoContext';

const context = () => jest.requireMock('../context') as { buildRevoContext: jest.Mock };
const greeting = () => jest.requireMock('../greeting') as { greetingExtrasFor: jest.Mock };

function mount(wants?: { context?: boolean }) {
  let got!: ReturnType<typeof useRevoContext>;
  function Probe() {
    got = useRevoContext(wants);
    return null;
  }
  const view = render(<Probe />);
  return { view, got: () => got, again: () => view.rerender(<Probe />) };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockApp.pages = [];
});

describe('Revo’s context, built when shown or asked for (TAB-9)', () => {
  it('[TAB-9] a screen that only hands Revo something builds nothing, however the account changes, until it asks', () => {
    const { got, again } = mount({ context: false });
    expect(got().context).toBeNull();
    expect(got().extras).toEqual({});
    // The account's pages change, three times.
    for (let i = 0; i < 3; i++) {
      mockApp.pages = [{ pageNumber: i + 1 }];
      again();
    }
    expect(context().buildRevoContext).not.toHaveBeenCalled();
    expect(greeting().greetingExtrasFor).not.toHaveBeenCalled();
    // Asked: built then, from the account as it is now, and its sources are there for what is attached.
    expect(got().build()).toEqual({ built: true });
    expect(context().buildRevoContext).toHaveBeenCalledTimes(1);
    expect(context().buildRevoContext.mock.calls[0][0].pages).toEqual([{ pageNumber: 3 }]);
    expect(got().sources()?.pages).toEqual([{ pageNumber: 3 }]);
  });

  it('[TAB-9] Revo’s own screens have the context as the account is now, as before', () => {
    const { got, again } = mount();
    expect(got().context).toEqual({ built: true });
    expect(got().extras).toEqual({ done: 0 });
    expect(context().buildRevoContext).toHaveBeenCalledTimes(1);
    mockApp.pages = [{ pageNumber: 9 }];
    again();
    expect(context().buildRevoContext).toHaveBeenCalledTimes(2);
  });
});
