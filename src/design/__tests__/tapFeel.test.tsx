// The few taps that are felt (BEHAVIOUR.md TAB-10), and only in Revisely Dev.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
const mockFelt: string[] = [];
jest.mock('../haptics', () => ({
  ...jest.requireActual('../haptics'),
  hapticOf: jest.fn(async (kind: string) => void mockFelt.push(kind)),
}));

import { DesignProvider } from '../DesignContext';
import { ThemeProvider } from '../../context/ThemeContext';
import { TabBar } from '../../navigation/TabBar';
import { PlayerCapsule, PlayerControls } from '../../components/reader/PlayerCapsule';
import { setTapsForTests } from '../../lib/release/tapsAndSounds';

const felt = () => mockFelt.splice(0);
const show = async (child: React.ReactNode) => {
  render(
    <DesignProvider initial={{}}>
      <ThemeProvider>{child}</ThemeProvider>
    </DesignProvider>,
  );
  await act(async () => {});
};

beforeEach(() => mockFelt.splice(0));
afterEach(() => setTapsForTests('taps', undefined));

describe('[TAB-10] a tab in the tab bar', () => {
  const routes = ['Home', 'ActivityTab', 'Read'].map((name) => ({ key: name, name }));
  const navigate = jest.fn();
  const bar = {
    state: {
      index: 0,
      routes,
      key: 'tabs',
      routeNames: routes.map((r) => r.name),
      type: 'tab',
      stale: false,
      history: [],
    },
    descriptors: Object.fromEntries(routes.map((r) => [r.key, { options: {} }])),
    navigation: { emit: jest.fn(() => ({ defaultPrevented: false })), navigate },
    position: { value: 0 },
  } as unknown as React.ComponentProps<typeof TabBar>;

  it('ticks as another tab is tapped; not the one already shown', async () => {
    setTapsForTests('taps', true);
    await show(<TabBar {...bar} />);
    fireEvent.press(screen.getByTestId('tab-Read'));
    expect(navigate).toHaveBeenCalledWith('Read');
    expect(felt()).toEqual(['selection']);
    fireEvent.press(screen.getByTestId('tab-Home'));
    expect(felt()).toEqual([]);
  });

  it('switched off (the store app): it goes there, and nothing is felt', async () => {
    setTapsForTests('taps', false);
    navigate.mockClear();
    await show(<TabBar {...bar} />);
    fireEvent.press(screen.getByTestId('tab-Read'));
    expect(navigate).toHaveBeenCalledWith('Read');
    expect(felt()).toEqual([]);
  });
});

describe('[TAB-10] play and pause in the reader’s player', () => {
  it.each(['playing', 'paused'] as const)('while %s: one light tap, and it does what it says', async (status) => {
    setTapsForTests('taps', true);
    const verse = { sura: 2, ayah: 57 };
    const player: PlayerControls = {
      state: { status, scope: 'page', verse } as never,
      voiceName: 'Al-Husary (Murattal)',
      speed: 1,
      onPlayPage: jest.fn(),
      onPause: jest.fn(),
      onResume: jest.fn(),
      onStop: jest.fn(),
      onPickReciter: jest.fn(),
      onSpeed: jest.fn(),
      onOptions: jest.fn(),
    };
    await show(<PlayerCapsule page={119} player={player} surface={{ background: '#F7F7F8', border: '#E5E7EB' }} />);
    fireEvent.press(screen.getByTestId('player-play-pause'));
    expect(felt()).toEqual(['light']);
    expect(player.onPause).toHaveBeenCalledTimes(status === 'playing' ? 1 : 0);
    expect(player.onResume).toHaveBeenCalledTimes(status === 'paused' ? 1 : 0);
  });
});
