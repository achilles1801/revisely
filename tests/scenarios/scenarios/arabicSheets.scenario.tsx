// Arabic's screens as they lay out, right to left (BEHAVIOUR.md LANG-3). On an iPhone the rows of the prayer alert's sheet, Athan
// voice and Revo's Memory were mirrored and their words stood at the left; the athan's choices were in English, the Hijri date had
// English digits, and Revo's glow stopped in a hard edge on a Pro Max (the pictures of Nov 30 2026).
import React from 'react';
import { I18nManager, StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

jest.mock('react-native/Libraries/ReactNative/I18nManager', () => {
  const actual = jest.requireActual('react-native/Libraries/ReactNative/I18nManager').default;
  return { __esModule: true, default: { ...actual, isRTL: true, getConstants: () => ({ ...actual.getConstants(), isRTL: true }) } };
});
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteLight, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(false), isDark: false, palette: paletteLight }) };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: jest.fn() }), useRoute: () => ({ params: { prayer: 'dhuhr' } }) }));
jest.mock('../../../src/components/prayer/useAthanPreview', () => ({ useAthanPreview: () => ({ playing: null, toggle: jest.fn() }) }));
jest.mock('../../../src/lib/athan', () => ({ ...jest.requireActual('../../../src/lib/athan'), athanEnabled: () => true }));

import { i18n, t } from '../../../src/i18n';
import { PrayerAlertSheet } from '../../../src/components/prayer/PrayerAlertSheet';
import AthanVoiceScreen from '../../../src/screens/prayer/AthanVoiceScreen';
import { RevoMemory } from '../../../src/components/revo/RevoPages';
import { __setRevoBackendForTests } from '../../../src/lib/revo/backend';
import { createMemoryRevoBackend } from '../../../src/lib/revo/memoryBackend';
import { ATHAN_BASE_URL } from '../../../src/lib/athan/catalog';
import { hijriDate } from '../../../src/lib/prayer/times';
import { setPrayerAlert } from '../../../src/lib/prayer/prefs';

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
beforeEach(async () => {
  await i18n.changeLanguage('ar');
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => CATALOG, headers: { get: () => null } })) as never;
});
afterEach(async () => {
  global.fetch = realFetch;
  await i18n.changeLanguage('en');
});
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
};

/** What is read of a rendered node (react-test-renderer has no types here). */
interface Node {
  type: unknown;
  parent: Node | null;
  children: (Node | string)[];
  props: { style?: object };
}
/** Every line drawn (a Text inside another is part of its line), with the side it is told to start at. */
function lines(): { text: string; align: unknown }[] {
  const words = (n: Node | string): string => (typeof n === 'string' ? n : n.children.map(words).join(''));
  const isText = (n: Node | null): boolean => n != null && (n.type as unknown) === 'Text';
  const inText = (n: Node) => {
    for (let p = n.parent; p; p = p.parent) if (isText(p)) return true;
    return false;
  };
  return (screen.UNSAFE_root as unknown as { findAll(keep: (n: Node) => boolean): Node[] })
    .findAll((n) => isText(n) && !inText(n))
    .map((n) => ({ text: words(n), align: (StyleSheet.flatten(n.props.style) as { textAlign?: string } | undefined)?.textAlign }));
}
const LATIN = /[A-Za-z]/;

it('[LANG-3] the prayer alert’s sheet in Arabic: every word is Arabic, and starts at the right with its row', async () => {
  expect(I18nManager.isRTL).toBe(true);
  setPrayerAlert('dhuhr', { sound: 'athan' });
  render(<PrayerAlertSheet prayer="dhuhr" onClose={() => undefined} onVoice={() => undefined} />);
  await flush();
  const all = lines();
  expect(all.filter((l) => LATIN.test(l.text))).toEqual([]);
  for (const text of ['التذكير قبلها', 'الصوت', 'النغمة المعتادة', 'الأذان', 'صامت', 'إشعار مرئي فقط', 'صوت الأذان', 'اختيار الصوت']) {
    // React Native turns 'left' to right, right to left (START_TEXT).
    expect({ text, at: all.find((l) => l.text === text)?.align }).toEqual({ text, at: 'left' });
  }
  screen.unmount();
});

it('[LANG-3] Athan voice in Arabic: its words are Arabic but the voices’ names, and its lines start at the right', async () => {
  render(<AthanVoiceScreen />);
  await flush();
  const all = lines();
  expect(all.map((l) => l.text)).toEqual(expect.arrayContaining(['أذان الظهر', 'Azzam Dweik', '٣٣٨ كيلوبايت', 'يشغّل الإشعار أول نصف دقيقة.']));
  expect(all.filter((l) => LATIN.test(l.text) && l.text !== 'Azzam Dweik')).toEqual([]);
  for (const text of ['Azzam Dweik', 'يشغّل الإشعار أول نصف دقيقة.']) expect({ text, at: all.find((l) => l.text === text)?.align }).toEqual({ text, at: 'left' });
  screen.unmount();
});

it('[LANG-3] Revo’s Memory in Arabic: its heading, its switch’s lines and its paragraph start at the right', async () => {
  __setRevoBackendForTests(createMemoryRevoBackend({}));
  render(<RevoMemory uid="u" settings={{ revoOn: true, memoryOn: true } as never} today="2026-11-30" onBack={() => undefined} />);
  await flush();
  const all = lines();
  for (const key of ['letRemember', 'letRememberSub', 'remembers', 'empty'] as const) {
    const text = t(`revo.memoryPage.${key}`);
    // The page's own title, centred, has the heading's words.
    const at = all.filter((l) => l.text === text && l.align !== 'center').map((l) => l.align);
    expect({ key, at }).toEqual({ key, at: ['left'] });
  }
  screen.unmount();
});

it('[LANG-3] the prayer sheet’s Hijri date in Arabic has Arabic’s digits; in English it is as it was', async () => {
  const day = new Date(2026, 9, 28, 12);
  expect(hijriDate(day)).toBe('١٧ جمادى الأولى ١٤٤٨');
  await i18n.changeLanguage('en');
  expect(hijriDate(day)).toBe('17 Jumada al-Ula 1448');
});
