// Room for Revo's button (REVO-25): screens that show it add useRevoFootprint() to their scroll
// view's bottom padding; it is 0 elsewhere, and doesn't change while the sheet hides the button.
import React from 'react';
import { NavigationRouteContext } from '@react-navigation/native';
import { act, renderHook } from '@testing-library/react-native';
import { REVO_BUTTON_FOOTPRINT, REVO_BUTTON_GAP, REVO_BUTTON_SIZE, setRevoButtonRoute, setRevoPresent, useRevoFootprint } from '../presence';

afterEach(() => {
  act(() => {
    setRevoPresent(false);
    setRevoButtonRoute(false);
  });
});

it('is the button’s room only where it shows: Revo on, on one of its screens', () => {
  const { result } = renderHook(() => useRevoFootprint());
  expect(result.current).toBe(0);
  act(() => setRevoPresent(true));
  expect(result.current).toBe(0); // Settings, the reader…: no button there
  act(() => setRevoButtonRoute(true));
  expect(result.current).toBe(REVO_BUTTON_FOOTPRINT);
  expect(REVO_BUTTON_FOOTPRINT).toBeGreaterThanOrEqual(REVO_BUTTON_SIZE + REVO_BUTTON_GAP);
  act(() => setRevoPresent(false)); // Revo off (or not a tester)
  expect(result.current).toBe(0);
});

it('[TAB-5] a screen renders nothing when the screen in front changes between one with the button and one without', () => {
  const on = (name: string) => ({ children }: { children: React.ReactNode }) =>
    React.createElement(NavigationRouteContext.Provider, { value: { key: `${name}-1`, name } }, children);
  let homeRenders = 0;
  let settingsRenders = 0;
  const home = renderHook(() => (homeRenders++, useRevoFootprint()), { wrapper: on('Dashboard') });
  const settings = renderHook(() => (settingsRenders++, useRevoFootprint()), { wrapper: on('Settings') });
  act(() => setRevoPresent(true));
  act(() => setRevoButtonRoute(true));
  expect(home.result.current).toBe(REVO_BUTTON_FOOTPRINT);
  expect(settings.result.current).toBe(0);
  const [homeHad, settingsHad] = [homeRenders, settingsRenders];
  // Home to Read and back, three times: the button leaves and returns; Home's room and Settings' stay as they are.
  for (let i = 0; i < 3; i++) {
    act(() => setRevoButtonRoute(false));
    act(() => setRevoButtonRoute(true));
  }
  expect(home.result.current).toBe(REVO_BUTTON_FOOTPRINT);
  expect(settings.result.current).toBe(0);
  expect(homeRenders).toBe(homeHad);
  expect(settingsRenders).toBe(settingsHad);
});
