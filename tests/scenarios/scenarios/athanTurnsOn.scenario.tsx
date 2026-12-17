// A prayer set to the athan is one that sounds (BEHAVIOUR.md ATHAN-2). Majd, Dec 17 2026: "i don't think the athan stuff
// works cuz i didn't get any sound notification when it was time for isha". He had set Isha to the athan from Home's
// prayer sheet: a prayer's row opens its sound with the bell off too, and choosing a sound there left the bell off, so
// nothing was scheduled for Isha at all. The real sheets, the real prefs, the real scheduling (lib/prayer/sync) into the
// harness's pending notifications.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PrayerSheet } from '../../../src/components/prayer/PrayerSheet';
import AthanVoiceScreen from '../../../src/screens/prayer/AthanVoiceScreen';
import { DEFAULT_PRAYER_PREFS, getPrayerPrefs, resetPrayerPrefsForTests, type PrayerPrefs } from '../../../src/lib/prayer/prefs';
import { dayTimes } from '../../../src/lib/prayer/times';
import { prayerSettings } from '../../../src/lib/prayer/place';
import { PLAN_DAYS } from '../../../src/lib/prayer/schedule';
import { syncPrayerNotifications } from '../../../src/lib/prayer/sync';
import { athanBaseUrl } from '../../../src/lib/athan/catalog';
import { resetAthanStoreForTests } from '../../../src/lib/athan/store';
import { allowNotifications, notAskedYet, pendingNotifications, permissionAsks } from '../harness/notifications';
import { refusedModals } from '../harness/modal';
import { restoreClock, setNow, setZone, ZONES } from '../harness/clock';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
const USER = { id: 'u1', fajrCalculationMethod: 'NorthAmerica' };
jest.mock('../../../src/context/AppContext', () => ({ useApp: () => ({ user: USER }) }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => new Promise(() => undefined)),
  watchHeadingAsync: jest.fn(async () => ({ remove: jest.fn() })),
}));
// The voice picker opened from Isha's sound.
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: jest.fn() }), useRoute: () => ({ params: { prayer: 'isha' } }) }));
jest.mock('../../../src/components/prayer/useAthanPreview', () => ({ useAthanPreview: () => ({ playing: null, toggle: jest.fn() }) }));

const CHICAGO = { latitude: 41.88, longitude: -87.63 };
const OFF = { on: false, before: 0, sound: 'standard', voice: null } as const;
/** Fajr and Maghrib on (the standard tone), the rest off: Isha's bell is off. */
const PREFS: PrayerPrefs = {
  ...DEFAULT_PRAYER_PREFS,
  place: CHICAGO,
  alerts: { fajr: { ...OFF, on: true }, dhuhr: OFF, asr: OFF, maghrib: { ...OFF, on: true }, isha: OFF },
};

const CATALOG = {
  version: 1,
  voices: [
    {
      id: 'azzam-dweik',
      enabled: true,
      name: 'Azzam Dweik',
      style: 'other',
      provenance: 'high',
      attribution: 'Azzam Dweik',
      license: 'Public Domain Mark 1.0',
      notif: { ios_caf: `${athanBaseUrl()}notif/azzam-dweik.caf`, duration_s: 29.5, ios_caf_bytes: 346000 },
    },
  ],
};
const realFetch = global.fetch;

beforeEach(() => {
  setZone(ZONES.chicago);
  setNow('2026-12-16 12:00');
  resetPrayerPrefsForTests(PREFS);
  resetAthanStoreForTests();
  // The catalog answers; a clip's download never finishes here (the standard tone plays until it has).
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => CATALOG, headers: { get: () => null } })) as never;
});
afterEach(() => {
  cleanup();
  global.fetch = realFetch;
  restoreClock();
});

const settle = async () => {
  for (let i = 0; i < 6; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
};

/** Schedules what the prayer settings now say, as PrayerSync does, and returns today's Isha if it is pending. */
async function ishaToday() {
  const now = new Date();
  const prefs = getPrayerPrefs();
  const settings = prayerSettings(USER as never, prefs);
  const days = Array.from({ length: PLAN_DAYS }, (_, i) =>
    dayTimes(CHICAGO, new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12), settings),
  );
  await act(async () => void (await syncPrayerNotifications({ now, days, alerts: prefs.alerts, place: 'Chicago' })));
  return pendingNotifications().find((n) => n.identifier === 'prayer-2026-12-16-isha');
}

async function chooseAthanForIsha() {
  render(<PrayerSheet visible tab="times" onTab={jest.fn()} onClose={jest.fn()} onOpenCalculation={jest.fn()} onOpenVoice={jest.fn()} />);
  await settle();
  expect(screen.getByTestId('prayer-bell-isha')).toHaveProp('accessibilityState', { checked: false });
  // Isha's row: its sound, with the bell off.
  fireEvent.press(screen.getByTestId('prayer-row-isha-sound'));
  await settle();
  fireEvent.press(screen.getByTestId('prayer-sound-athan'));
  await settle();
}

describe('a prayer set to the athan sounds (ATHAN-2)', () => {
  it('[ATHAN-2] Isha set to the athan from the prayer sheet, its bell off: the bell turns on and Isha is scheduled, with the standard tone until a voice is on the phone', async () => {
    allowNotifications();
    // Before: nothing for Isha.
    expect(await ishaToday()).toBeUndefined();

    await chooseAthanForIsha();
    fireEvent.press(screen.getByTestId('prayer-alert-done'));
    await settle();

    expect(getPrayerPrefs().alerts.isha).toMatchObject({ on: true, sound: 'athan' });
    await waitFor(() => expect(screen.getByTestId('prayer-bell-isha')).toHaveProp('accessibilityState', { checked: true }));
    expect(screen.getByTestId('prayer-row-isha')).toHaveProp('accessibilityLabel', expect.stringContaining('Athan'));
    const isha = await ishaToday();
    expect(isha).toBeDefined();
    // No voice yet: the standard tone (ATHAN-3), never quiet.
    expect(isha!.content.sound).toBe(true);
    expect(isha!.content.interruptionLevel).toBe('timeSensitive');
    // The prayers that were off and weren't touched stay off.
    expect(pendingNotifications().some((n) => n.identifier.endsWith('-dhuhr') || n.identifier.endsWith('-asr'))).toBe(false);
  });

  it('[ATHAN-2] [SHEET-1] notifications not asked yet: nothing asks over the sound sheet; once it has gone the app asks, and Allow turns Isha on', async () => {
    notAskedYet('granted');
    await chooseAthanForIsha();
    // While the sound's sheet is up: no second sheet (iOS would refuse it and freeze the screen), and iOS isn't asked.
    expect(screen.queryByTestId('prayer-notify-ask')).toBeNull();
    expect(refusedModals()).toEqual([]);
    expect(getPrayerPrefs().alerts.isha).toMatchObject({ on: false, sound: 'athan' });

    fireEvent.press(screen.getByTestId('prayer-alert-done'));
    await waitFor(() => expect(screen.getByTestId('prayer-notify-ask')).toBeTruthy(), { timeout: 3000 });
    expect(refusedModals()).toEqual([]);
    fireEvent.press(screen.getByText('Allow notifications'));
    // The sheet's action runs once it has gone.
    await waitFor(() => expect(permissionAsks()).toBe(1), { timeout: 3000 });
    await settle();
    expect(getPrayerPrefs().alerts.isha).toMatchObject({ on: true, sound: 'athan' });
    expect(await ishaToday()).toBeDefined();
  });

  it('[ATHAN-2] a voice chosen for Isha, its bell off: Isha is on, in that voice', async () => {
    allowNotifications();
    resetPrayerPrefsForTests({ ...PREFS, alerts: { ...PREFS.alerts, isha: { ...OFF, sound: 'athan' } } });
    render(<AthanVoiceScreen />);
    await settle();
    fireEvent.press(screen.getByText('Azzam Dweik'));
    await settle();
    expect(getPrayerPrefs().alerts.isha).toMatchObject({ on: true, sound: 'athan', voice: 'azzam-dweik' });
    const isha = await ishaToday();
    expect(isha).toBeDefined();
    // Its clip hasn't downloaded: the standard tone until it has (ATHAN-3).
    expect(isha!.content.sound).toBe(true);
  });
});
