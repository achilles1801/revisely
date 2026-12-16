import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }: { name: string }) => <Text testID={`icon-${name}`}>{name}</Text> };
});
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
const mockApp: Record<string, unknown> = {};
jest.mock('../../../context/AppContext', () => ({ useApp: () => mockApp }));
let mockPermission = { granted: true, status: 'granted', canAskAgain: true };
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => mockPermission),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
}));
let mockLocationGranted = true;
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: mockLocationGranted, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => new Promise(() => undefined)),
  watchHeadingAsync: jest.fn(async () => ({ remove: jest.fn() })),
}));

// The athan is Revisely Dev's, on iPhone (lib/athan `athanEnabled`).
const mockAthan = { enabled: true };
jest.mock('../../../lib/athan', () => ({ athanEnabled: () => mockAthan.enabled }));
jest.mock('../useChosenAthanVoice', () => ({ useChosenAthanVoice: () => ({ id: 'azzam-dweik', name: 'Azzam Dweik' }) }));
jest.mock('../../../lib/prayer/soundPreview', () => ({ previewPrayerSound: jest.fn(async () => undefined) }));

import { PrayerSheet } from '../PrayerSheet';
import { i18n } from '../../../i18n';
import { DEFAULT_PRAYER_PREFS, getPrayerPrefs, resetPrayerPrefsForTests } from '../../../lib/prayer/prefs';
import { countdown, dayTimes, formatTime } from '../../../lib/prayer/times';
import { paletteLight } from '../../../theme/v2';

const LONDON = { latitude: 51.51, longitude: -0.13 };
const SETTINGS = { method: 'MoonsightingCommittee', highLatitude: 'recommended', madhab: 'standard', adjustments: DEFAULT_PRAYER_PREFS.adjustments } as const;
const DAY = dayTimes(LONDON, new Date(2026, 9, 28, 12), SETTINGS);
// An hour after Dhuhr: Dhuhr is now, Asr next.
const NOW = new Date(DAY.dhuhr!.getTime() + 3600_000);
const flat = (s: unknown) => StyleSheet.flatten(s as never) as Record<string, unknown>;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockPermission = { granted: true, status: 'granted', canAskAgain: true };
  mockLocationGranted = true;
  resetPrayerPrefsForTests({ ...DEFAULT_PRAYER_PREFS, place: LONDON });
  Object.assign(mockApp, { user: { id: 'u1', fajrCalculationMethod: 'MoonsightingCommittee', previewTester: true } });
});
afterEach(() => jest.useRealTimers());

function open(tab: 'times' | 'qibla' = 'times') {
  const onTab = jest.fn();
  const onOpenCalculation = jest.fn();
  const onOpenVoice = jest.fn();
  render(<PrayerSheet visible tab={tab} onTab={onTab} onClose={jest.fn()} onOpenCalculation={onOpenCalculation} onOpenVoice={onOpenVoice} />);
  return { onTab, onOpenCalculation, onOpenVoice };
}

describe('<PrayerSheet /> Times', () => {
  it('[LANG-3] each prayer is named once: in English with its Arabic beside it, in Arabic just its Arabic name', async () => {
    open();
    await act(async () => {});
    expect(within(screen.getByTestId('prayer-row-fajr')).getByText('Fajr')).toBeTruthy();
    expect(within(screen.getByTestId('prayer-row-fajr')).getAllByText('الفجر')).toHaveLength(1);
    screen.unmount();
    await i18n.changeLanguage('ar');
    try {
      open();
      await act(async () => {});
      expect(within(screen.getByTestId('prayer-row-fajr')).getAllByText('الفجر')).toHaveLength(1);
      expect(within(screen.getByTestId('prayer-row-isha')).getAllByText('العشاء')).toHaveLength(1);
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it('the next prayer and its countdown, the dates, and the place', async () => {
    open();
    await act(async () => {});
    const head = screen.getByTestId('prayer-headline');
    expect(head).toHaveTextContent(`Asr ${countdown(DAY.asr!.getTime() - NOW.getTime())}`);
    expect(screen.getByText(/Wednesday 28 October · 17 Jumada al-Ula 1448/)).toBeTruthy();
    expect(screen.getByText('London, United Kingdom')).toBeTruthy();
  });

  it('six rows: the next one in the accent with its countdown, the current one "Now", sunrise without a bell', async () => {
    open();
    await act(async () => {});
    for (const n of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) expect(screen.getByTestId(`prayer-row-${n}`)).toBeTruthy();
    const asr = screen.getByTestId('prayer-row-asr');
    expect(flat(asr.props.style).backgroundColor).toBe(paletteLight.accentSubtle);
    expect(within(asr).getByText(formatTime(DAY.asr!))).toBeTruthy();
    expect(within(asr).getByText(countdown(DAY.asr!.getTime() - NOW.getTime()))).toBeTruthy();
    expect(within(screen.getByTestId('prayer-row-dhuhr')).getByText('Now')).toBeTruthy();
    expect(screen.queryByTestId('prayer-bell-sunrise')).toBeNull();
    expect(within(asr).getByText('العصر')).toBeTruthy();
  });

  it('a bell turns that prayer’s notification on (allowed already) and off', async () => {
    open();
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByTestId('prayer-bell-maghrib'));
    });
    expect(getPrayerPrefs().alerts.maghrib.on).toBe(true);
    await act(async () => {
      fireEvent.press(screen.getByTestId('prayer-bell-maghrib'));
    });
    expect(getPrayerPrefs().alerts.maghrib.on).toBe(false);
  });

  it('not allowed yet: an in-app line first ("Turn on prayer notifications?"), and the bell stays off', async () => {
    mockPermission = { granted: false, status: 'undetermined', canAskAgain: true };
    open();
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByTestId('prayer-bell-asr'));
    });
    expect(screen.getByText('Turn on prayer notifications?')).toBeTruthy();
    expect(getPrayerPrefs().alerts.asr.on).toBe(false);
  });

  it('refused before: Notifications are off, Open Settings', async () => {
    mockPermission = { granted: false, status: 'denied', canAskAgain: false };
    open();
    await act(async () => {});
    await act(async () => {
      fireEvent.press(screen.getByTestId('prayer-bell-asr'));
    });
    expect(screen.getByText('Notifications are off for Revisely')).toBeTruthy();
    expect(screen.getByText('Open Settings')).toBeTruthy();
  });

  it('a prayer’s row opens its reminder and sound; set to the athan, Voice opens the picker for that prayer', async () => {
    resetPrayerPrefsForTests({
      ...DEFAULT_PRAYER_PREFS,
      place: LONDON,
      alerts: { ...DEFAULT_PRAYER_PREFS.alerts, maghrib: { on: true, before: 10, sound: 'standard', voice: null } },
    });
    const { onOpenVoice } = open();
    await act(async () => {});
    // A prayer that notifies says how; one that doesn't says nothing more. Sunrise has no sound to choose.
    expect(within(screen.getByTestId('prayer-row-maghrib')).getByText('Standard tone · 10 min before')).toBeTruthy();
    expect(within(screen.getByTestId('prayer-row-isha')).queryByText(/Standard tone/)).toBeNull();
    expect(screen.queryByTestId('prayer-row-sunrise-sound')).toBeNull();
    expect(screen.queryByTestId('prayer-alert-sheet')).toBeNull();
    fireEvent.press(screen.getByTestId('prayer-row-maghrib-sound'));
    const sheet = screen.getByTestId('prayer-alert-sheet');
    fireEvent.press(within(sheet).getByTestId('prayer-sound-athan'));
    expect(getPrayerPrefs().alerts.maghrib.sound).toBe('athan');
    expect(within(screen.getByTestId('prayer-row-maghrib')).getByText('Athan · 10 min before')).toBeTruthy();
    expect(within(screen.getByTestId('prayer-athan-voice')).getByText('Azzam Dweik')).toBeTruthy();
    fireEvent.press(screen.getByTestId('prayer-athan-voice'));
    expect(onOpenVoice).toHaveBeenCalledWith('maghrib');
    fireEvent.press(screen.getByTestId('prayer-row-isha-sound'));
    fireEvent.press(within(screen.getByTestId('prayer-alert-sheet')).getByTestId('prayer-sound-silent'));
    expect(getPrayerPrefs().alerts.isha.sound).toBe('silent');
  });

  it('Calculation shows the method and Asr, and opens its screen', async () => {
    const { onOpenCalculation } = open();
    await act(async () => {});
    expect(within(screen.getByTestId('prayer-calculation')).getByText('Moonsighting · Standard')).toBeTruthy();
    fireEvent.press(screen.getByTestId('prayer-calculation'));
    expect(onOpenCalculation).toHaveBeenCalled();
  });

  it('the tabs: Qibla shows the compass', async () => {
    const { onTab } = open();
    await act(async () => {});
    fireEvent.press(within(screen.getByTestId('prayer-tabs')).getByText('Qibla'));
    expect(onTab).toHaveBeenCalledWith('qibla');
  });

  it('nowhere to work times out for: asks for location, saying it stays on the phone', async () => {
    resetPrayerPrefsForTests(DEFAULT_PRAYER_PREFS);
    Object.assign(mockApp, { user: { id: 'u1', fajrCalculationMethod: 'NorthAmerica', locationCoords: null } });
    mockLocationGranted = false;
    open();
    await act(async () => {});
    expect(screen.getByTestId('prayer-location-needs-permission')).toBeTruthy();
    expect(screen.getByText(/Your location stays on this phone/)).toBeTruthy();
    expect(screen.getByTestId('prayer-done')).toHaveTextContent('Not now');
  });
});
