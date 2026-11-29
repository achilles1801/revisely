// Athan voice with no connection (BEHAVIOUR.md ATHAN-5; Majd, Nov 29 2026: the redesign audit's small fixes, "build"). It
// said "Check your connection and try again" with nothing to tap, over an empty "Voices". The real screen and the real
// store (lib/athan), whose network fails and then answers.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AthanVoiceScreen from '../../../src/screens/prayer/AthanVoiceScreen';
import { ATHAN_BASE_URL } from '../../../src/lib/athan/catalog';
import { refreshAthanCatalog } from '../../../src/lib/athan/store';

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: jest.fn() }), useRoute: () => ({}) }));
jest.mock('../../../src/components/prayer/useAthanPreview', () => ({ useAthanPreview: () => ({ playing: null, toggle: jest.fn() }) }));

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
      license_url: 'https://creativecommons.org/publicdomain/mark/1.0/',
      source_page: 'https://archive.org/details/azzam-dweik',
      notif: { ios_caf: `${ATHAN_BASE_URL}notif/azzam-dweik.caf`, m4a: `${ATHAN_BASE_URL}notif/azzam-dweik.m4a`, duration_s: 29, ios_caf_bytes: 346000 },
    },
  ],
};

const realFetch = global.fetch;
afterEach(() => {
  global.fetch = realFetch;
});
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
};

it('[ATHAN-5] with no connection: one line and Try again, no empty Voices; a tap reads the voices once there is one', async () => {
  const net = jest.fn(async (): Promise<unknown> => {
    throw new TypeError('Network request failed');
  });
  global.fetch = net as never;
  render(<AthanVoiceScreen />);
  await flush();
  expect(screen.getByTestId('athan-catalog-status')).toHaveTextContent("Couldn't load the voices. Check your connection.");
  expect(screen.queryByText('Voices')).toBeNull();
  expect(screen.queryByText('A notification plays the first 30 seconds.')).toBeNull();

  // Still none: the same line, and it asked.
  const asked = net.mock.calls.length;
  fireEvent.press(screen.getByTestId('athan-try-again'));
  await flush();
  expect(net.mock.calls.length).toBe(asked + 1);
  expect(screen.getByTestId('athan-try-again')).toBeTruthy();

  // Back online: the voices come, and the line goes.
  net.mockImplementation(async () => ({ ok: true, status: 200, json: async () => CATALOG, headers: { get: () => null } }));
  fireEvent.press(screen.getByTestId('athan-try-again'));
  await flush();
  expect(screen.queryByTestId('athan-catalog-status')).toBeNull();
  expect(screen.queryByTestId('athan-try-again')).toBeNull();
  expect(screen.getByText('Azzam Dweik')).toBeTruthy();
  expect(screen.getByText('Voices')).toBeTruthy();

  // A later read that fails keeps the voices, with the line and Try again over them.
  net.mockImplementation(async () => {
    throw new TypeError('Network request failed');
  });
  await act(async () => void (await refreshAthanCatalog({ force: true })));
  await flush();
  expect(screen.getByText('Azzam Dweik')).toBeTruthy();
  expect(screen.getByTestId('athan-try-again')).toBeTruthy();
});
