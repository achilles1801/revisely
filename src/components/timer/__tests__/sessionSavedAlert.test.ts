// Ending a timer says where its time went (SESS-14; Majd, Dec 5 2026: "i ended the timer and clicked add pages so it took me to today's
// journal but there was no where to do that").
import { Alert } from 'react-native';
import { alertSessionSaved } from '../sessionSavedAlert';
import { navigateToActivityDay } from '../../../navigation/navigationRef';
import { storeAppBefore105 } from '../../../lib/release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

let mockDev = true;
jest.mock('../../../lib/variant', () => ({ ...jest.requireActual('../../../lib/variant'), isDevVariant: () => mockDev }));
jest.mock('../../../navigation/navigationRef', () => ({ navigateToActivityDay: jest.fn() }));

const buttons = () => (jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? []) as { text: string; onPress?: () => void }[];
const press = (text: string) => buttons().find((b) => b.text === text)?.onPress?.();

beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(navigateToActivityDay).mockClear();
  mockDev = true;
});

describe('[SESS-14] where a timer’s time went', () => {
  it('a timer in a revision: its time is the revision’s, with View, never Add pages', () => {
    alertSessionSaved('2026-12-05', 25 * 60, undefined, { pages: [], sessionId: null, into: 'revision' });
    expect(jest.mocked(Alert.alert).mock.calls[0].slice(0, 2)).toEqual(['Added to your revision', '25m of revising time, with the pages you marked.']);
    expect(buttons().map((b) => b.text)).toEqual(['Done', 'View']);
    press('View');
    expect(navigateToActivityDay).toHaveBeenCalledWith('2026-12-05');
  });

  it('a timed reading: Add pages opens the Revised sheet on its day, with its minutes', () => {
    alertSessionSaved('2026-12-05', 12 * 60 + 20, undefined, { pages: [], sessionId: 'r1', into: 'reading' });
    press('Add pages');
    expect(navigateToActivityDay).toHaveBeenCalledWith('2026-12-05', undefined, undefined, { sitting: 'r1', minutes: 12 });
  });

  it('the App Store app: its day in Activity, as before', () => {
    mockDev = false;
    alertSessionSaved('2026-12-05', 600, undefined, { pages: [], sessionId: 'r1', into: 'reading' });
    press('Add pages');
    expect(navigateToActivityDay).toHaveBeenCalledWith('2026-12-05');
  });
});
