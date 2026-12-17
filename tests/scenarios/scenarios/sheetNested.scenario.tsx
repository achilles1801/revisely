// A sheet closed together with the sheet it holds (SHEET-1). Majd, Dec 17 2026: "when i click on prayer time and it opens
// up the ui i click on one of the prayers like isha when athan picked then i click voice and when it takes me to the voice
// ui the screen freezes and i need to restart the app". Voice closed a prayer's sheet and the prayer sheet holding it in
// one render; React Native dismissed the prayer sheet's modal first, and iOS, asked to dismiss a modal that is presenting
// another, dismisses only the other one. The prayer sheet's modal stayed over the Voice screen, invisible, taking every
// touch. The harness's Modal is iOS's (harness/modal: strandedModals). The real sheets: PrayerSheet, PrayerAlertSheet,
// v2/Sheet. Home and Settings both host the prayer sheet this way, closing it as they push the screen.
import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { PrayerSheet } from '../../../src/components/prayer/PrayerSheet';
import { DEFAULT_PRAYER_PREFS, resetPrayerPrefsForTests, type PrayerName } from '../../../src/lib/prayer/prefs';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
jest.mock('../../../src/context/AppContext', () => ({ useApp: () => ({ user: { id: 'u1', fajrCalculationMethod: 'NorthAmerica' } }) }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted', canAskAgain: true })) }));
// The athan and its voice: the store app's iPhone has them from 1.0.5.
jest.mock('../../../src/lib/athan', () => ({ ...jest.requireActual('../../../src/lib/athan'), athanEnabled: () => true }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => new Promise(() => undefined)),
  watchHeadingAsync: jest.fn(async () => ({ remove: jest.fn() })),
}));

type ModalMock = { strandedModals: () => string[]; refusedModals: () => string[] };
const modals = () => jest.requireMock<ModalMock>('react-native/Libraries/Modal/Modal');

/** Home (or Settings): the prayer sheet over it, closed as a screen of its own is pushed (DashboardScreen, SettingsScreen). */
function Host() {
  const [open, setOpen] = useState(true);
  const [pushed, setPushed] = useState<string | null>(null);
  const [taps, setTaps] = useState(0);
  return (
    <>
      {pushed ? (
        <Pressable testID="pushed-screen" onPress={() => setTaps((n) => n + 1)}>
          <Text>{`${pushed} ${taps}`}</Text>
        </Pressable>
      ) : null}
      <PrayerSheet
        visible={open}
        tab="times"
        onTab={() => undefined}
        onClose={() => setOpen(false)}
        onOpenCalculation={() => {
          setOpen(false);
          setPushed('calculation');
        }}
        onOpenVoice={(prayer: PrayerName) => {
          setOpen(false);
          setPushed(`voice ${prayer}`);
        }}
      />
    </>
  );
}

async function until(done: () => boolean, what: string, ms = 3000) {
  const end = performance.now() + ms;
  while (!done()) {
    if (performance.now() > end) throw new Error(`timed out waiting for ${what}`);
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  }
}
const gone = (id: string) => screen.queryByTestId(id) == null;

/** A tap on the pushed screen, as a finger would: lost while a modal is left over it. */
function tapPushed() {
  const left = modals().strandedModals();
  if (left.length > 0) throw new Error(`the pushed screen got no tap: ${left.join(', ')} was left over it, taking every touch`);
  fireEvent.press(screen.getByTestId('pushed-screen'));
}

beforeEach(() => {
  resetPrayerPrefsForTests({
    ...DEFAULT_PRAYER_PREFS,
    place: { latitude: 41.88, longitude: -87.63 },
    alerts: { ...DEFAULT_PRAYER_PREFS.alerts, isha: { ...DEFAULT_PRAYER_PREFS.alerts.isha, sound: 'athan' } },
  });
});

describe('a sheet closed together with the sheet it holds (SHEET-1)', () => {
  it('[SHEET-1] Isha’s sheet, then Voice: both sheets go and the Voice screen takes taps', async () => {
    render(<Host />);
    await until(() => screen.queryByTestId('prayer-row-isha-sound') != null, 'the prayer sheet’s times');
    fireEvent.press(screen.getByTestId('prayer-row-isha-sound'));
    await until(() => screen.queryByTestId('prayer-athan-voice') != null, 'Isha’s sheet with its Voice row');

    fireEvent.press(screen.getByTestId('prayer-athan-voice'));
    await until(() => gone('prayer-alert-sheet') && gone('prayer-sheet'), 'both sheets to go');
    // Each modal reports it has gone (Sheet's onHidden waits for it), and none is left over the screen.
    await act(async () => void (await new Promise((r) => setTimeout(r, 1200))));
    expect(modals().strandedModals()).toEqual([]);
    expect(modals().refusedModals()).toEqual([]);
    tapPushed();
    expect(screen.getByTestId('pushed-screen')).toHaveTextContent('voice isha 1');
  });

  it('[SHEET-1] Calculation, from the prayer sheet with nothing open in it: the sheet goes and the screen takes taps', async () => {
    render(<Host />);
    await until(() => screen.queryByTestId('prayer-calculation') != null, 'the prayer sheet’s Calculation');
    fireEvent.press(screen.getByTestId('prayer-calculation'));
    await until(() => gone('prayer-sheet'), 'the prayer sheet to go');
    await act(async () => void (await new Promise((r) => setTimeout(r, 1200))));
    expect(modals().strandedModals()).toEqual([]);
    tapPushed();
    expect(screen.getByTestId('pushed-screen')).toHaveTextContent('calculation 1');
  });
});
