// READ-3: the player's ▶ and ❚❚ are filled as the mic beside it, with the mic's glyph colour, in every theme and accent.
import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';
import { PlayerCapsule, PlayerControls } from '../PlayerCapsule';
import { ReciteMic } from '../../reciteLive/ReciteMic';
import { ACCENTS } from '../../../theme/v2';
import type { AccentName } from '../../../theme/v2';

let mockIsDark = false;
let mockAccent: AccentName = 'indigo';
jest.mock('../../../context/ThemeContext', () => {
  const { paletteV2, v2ThemeColors } = jest.requireActual('../../../theme/v2');
  return {
    useTheme: () => ({ palette: paletteV2(mockIsDark, mockAccent), theme: v2ThemeColors(mockIsDark, mockAccent), isDark: mockIsDark }),
  };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const SURFACE = { background: '#F7F7F8', border: '#E5E7EB' };
const VERSE = { sura: 2, ayah: 57 };
const player = (state: PlayerControls['state']): PlayerControls => ({
  state,
  voiceName: 'Al-Husary (Murattal)',
  speed: 1,
  onPlayPage: jest.fn(),
  onPause: jest.fn(),
  onResume: jest.fn(),
  onStop: jest.fn(),
  onPickReciter: jest.fn(),
  onSpeed: jest.fn(),
  onOptions: jest.fn(),
});

/** The colour a round button is filled with: its own, or the disc's inside it. */
function fillOf(node: ReturnType<ReturnType<typeof render>['getByTestId']>): string | undefined {
  for (const n of [node, ...node.findAll(() => true)]) {
    const bg = StyleSheet.flatten(n.props.style)?.backgroundColor;
    if (bg) return bg as string;
  }
  return undefined;
}

function mic() {
  const view = render(<ReciteMic mode="recite" onPress={jest.fn()} onLongPress={jest.fn()} />);
  const found = { fill: fillOf(view.getByTestId('recite-mic')), glyph: view.UNSAFE_getByType(Ionicons).props.color as string };
  view.unmount();
  return found;
}

const cases = ACCENTS.flatMap((accent) => [false, true].map((dark) => [accent, dark ? 'dark' : 'light'] as const));

describe.each(cases)('%s, %s', (accent, theme) => {
  beforeEach(() => {
    mockAccent = accent;
    mockIsDark = theme === 'dark';
  });

  it.each([
    ['▶ on the page', { status: 'idle', verse: null }, 'player-play-page', 'play'],
    ['❚❚ while it plays', { status: 'playing', verse: VERSE }, 'player-play-pause', 'pause'],
    ['▶ while paused', { status: 'paused', verse: VERSE }, 'player-play-pause', 'play'],
    ['Retry after it failed', { status: 'error', verse: VERSE }, 'player-play-pause', 'refresh'],
  ] as const)('%s is the mic’s colour', (_, state, id, icon) => {
    const m = mic();
    const view = render(<PlayerCapsule surface={SURFACE} player={player(state as PlayerControls['state'])} page={3} />);
    expect(fillOf(view.getByTestId(id))).toBe(m.fill);
    const glyph = view.UNSAFE_getAllByType(Ionicons).find((i) => i.props.name === icon);
    expect(glyph?.props.color).toBe(m.glyph);
  });

  it('the spinner while it loads is the mic’s glyph colour', () => {
    const m = mic();
    const view = render(<PlayerCapsule surface={SURFACE} player={player({ status: 'loading', verse: VERSE })} page={3} />);
    expect(fillOf(view.getByTestId('player-play-pause'))).toBe(m.fill);
    expect(view.UNSAFE_getByType(ActivityIndicator).props.color).toBe(m.glyph);
  });
});
