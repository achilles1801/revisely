// The E2E build's start (src/lib/e2e/theme.ts, run by install.ts): a fresh install's
// theme is chosen before the app starts, so the flows' screenshots are always light.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { THEME_KEY as APP_THEME_KEY, resolveThemeMode } from '../../../context/ThemeContext';
import { THEME_KEY, handleThemeLink, pinFreshTheme } from '../theme';

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('uses the key ThemeContext reads', () => {
  expect(THEME_KEY).toBe(APP_THEME_KEY);
});

it('chooses light for a fresh install, even when this launch has already written keys', async () => {
  // The store check's app config, written before the theme looked: an "existing install".
  await AsyncStorage.setItem('@revisely_app_config', '{}');
  await pinFreshTheme();
  const saved = await AsyncStorage.getItem(THEME_KEY);
  expect(saved).toBe('light');
  expect(resolveThemeMode(saved, null, false, true)).toBe('light');
});

it('keeps a choice already made', async () => {
  await AsyncStorage.setItem(THEME_KEY, 'dark');
  await pinFreshTheme();
  expect(await AsyncStorage.getItem(THEME_KEY)).toBe('dark');
});

it('a theme link sets the next launch’s theme, light or dark, and leaves other links alone', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  expect(handleThemeLink('revisely://e2e/theme?choice=dark')).toBe(true);
  await new Promise((r) => setImmediate(r));
  expect(await AsyncStorage.getItem(THEME_KEY)).toBe('dark');
  expect(handleThemeLink('revisely://e2e/theme?choice=light')).toBe(true);
  await new Promise((r) => setImmediate(r));
  expect(await AsyncStorage.getItem(THEME_KEY)).toBe('light');
  expect(handleThemeLink('revisely://e2e/theme?choice=blue')).toBe(false);
  expect(handleThemeLink('revisely://e2e/home-v3?on=1')).toBe(false);
  log.mockRestore();
});
