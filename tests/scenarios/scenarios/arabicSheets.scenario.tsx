// Arabic's screens as they lay out, right to left (BEHAVIOUR.md LANG-3), and what stands between their words (LANG-4). On an iPhone the rows of the prayer alert's sheet, Athan
// voice and Revo's Memory were mirrored and their words stood at the left; the athan's choices were in English, the Hijri date had
// English digits, and Revo's glow stopped in a hard edge on a Pro Max (the pictures of Nov 30 2026).
import React from 'react';
import { I18nManager, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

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
import { InfoLine, MinutesField } from '../../../src/components/activity/AddSheetParts';
import { MemorizedPreview } from '../../../src/components/activity/MemorizedPreview';
import { ayahsOnPage } from '../../../src/lib/ayahKeys';
import { describeAyahs, describePassage } from '../../../src/lib/passages';
import { hijriDate } from '../../../src/lib/prayer/times';
import { setPrayerAlert } from '../../../src/lib/prayer/prefs';
import { memorizingToday } from '../../../src/lib/memorizing/today';
import { todayLines } from '../../../src/lib/todayLines';
import { weekLines, weekTimeLines } from '../../../src/lib/weekPanel';
import { workedLines } from '../../../src/components/activity/dayFacts';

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

it('[LANG-3] a Memorized entry’s sheet in Arabic: its name, what it says under it and the closing line start at the right', () => {
  const page = ayahsOnPage(562);
  render(
    <>
      <MemorizedPreview pages={[562]} ayahs={[...page]} memorized={new Set()} name="الملك، الصفحة ١" onOpen={() => undefined} onChange={() => undefined} />
      <InfoLine text={t('activity.entry.foot')} />
    </>,
  );
  const all = lines();
  for (const text of ['الملك، الصفحة ١', t('activity.entry.foot')]) expect({ text, at: all.find((l) => l.text === text)?.align }).toEqual({ text, at: 'left' });
  expect(StyleSheet.flatten(screen.getByTestId('add-memorized-sub').props.style)).toMatchObject({ textAlign: 'left' });
  screen.unmount();
});

it('[LANG-3] the minutes in Arabic: Arabic’s digits at the right, the unit at the other end, and Western digits kept', async () => {
  const onChange = jest.fn();
  const field = render(<MinutesField value="25" onChange={onChange} testID="minutes" />);
  const input = () => screen.getByTestId('minutes');
  expect(input().props.value).toBe('٢٥');
  expect(input().props.placeholder).toBe('٠');
  // An input's left and right are the screen's own, unlike a Text's.
  expect(StyleSheet.flatten(input().props.style)).toMatchObject({ flex: 1, textAlign: 'right' });
  expect(lines()).toEqual([expect.objectContaining({ text: 'د' })]);
  for (const [typed, kept] of [['٢٥٣', '253'], ['253', '253'], ['٢5', '25'], ['۲۵', '25'], ['٢٥ د', '25'], ['', '']]) {
    fireEvent.changeText(input(), typed);
    expect(onChange).toHaveBeenLastCalledWith(kept);
  }
  field.rerender(<MinutesField value="" onChange={onChange} testID="minutes" />);
  expect(input().props.value).toBe('');
  // English: as it was.
  await i18n.changeLanguage('en');
  field.rerender(<MinutesField value="1440" onChange={onChange} testID="minutes" />);
  expect(input().props.value).toBe('1440');
  field.unmount();
});

it('[LANG-4] in Arabic no dot stands beside a number, which reads as a zero there: Home, a day, the week, a place; in English they are as they were', async () => {
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const today = todayLines('not_started', range(562, 581), new Set<number>(), 0, 0, undefined, 0);
  const said = () => {
    const prefs = { goal: { kind: 'pages' as const, n: 2 }, rest: [], hidden: false, pausedOn: null, past: [] };
    const now = memorizingToday({ prefs, items: [{ day: '2026-11-30', pages: [578] }], sessions: [], streak: { days: 4, longest: 4, waiting: false }, leftOff: ayahsOnPage(50)[5], lastDay: '2026-11-30', today: '2026-11-30' })!;
    const lines = todayLines('not_started', range(562, 581), new Set<number>(), 0, 0, undefined, 0);
    return [
      now.status,
      now.place,
      lines.brief ?? '',
      ...[...workedLines(8)],
      ...weekLines(5, 7, 65),
      ...weekTimeLines(5, 7, 65),
      describePassage(range(562, 565), { juz: true }),
      describeAyahs(ayahsOnPage(50).slice(0, 5)),
    ].map((x) => x.replace(/\u00a0/g, ' '));
  };
  const arabic = said();
  expect(arabic.filter((x) => /·\s*[٠-٩]|[٠-٩٪]\s*·/.test(x))).toEqual([]);
  expect(arabic.join(' ')).toMatch(/[٠-٩]/);
  expect(arabic).toContain('عملت عليه، ٨ د');
  expect(today.empty).toBeFalsy();

  await i18n.changeLanguage('en');
  const english = said();
  expect(english).toContain('Worked on · 8 min');
  expect(english.some((x) => /50% of today’s goal · 4 days in a row/.test(x))).toBe(true);
  expect(english.some((x) => /^5 of 7 days revised · 1 h 5 min read$/.test(x))).toBe(true);
});
