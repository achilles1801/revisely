// What a sheet keeps at its foot stops growing with the text (BEHAVIOUR.md SHEET-3), and Revo's memory switch is level with
// its row (SET-6). Found by the redesign audit's captures at iPhone's largest text on an SE (run 46264912945): "Done" a
// seventh of the screen. The real sheets; heights estimated as the phone lays them out (jest/staticFit).
import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { act, cleanup, render, screen, within } from '@testing-library/react-native';
import { Sheet } from '../../../src/components/v2/Sheet';
import { ActionSheet } from '../../../src/components/v2/ActionSheet';
import { PagesSheet } from '../../../src/components/revision/PagesSheet';
import { RevoMemory, RevoOptIn } from '../../../src/components/revo/RevoPages';
import { __setRevoBackendForTests } from '../../../src/lib/revo/backend';
import { createMemoryRevoBackend } from '../../../src/lib/revo/memoryBackend';
import { heightOf, type HostNode } from '../../../jest/staticFit';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../../../src/context/ThemeContext', () => {
  const { paletteDark, v2ThemeColors } = require('../../../src/theme/v2');
  return { useTheme: () => ({ theme: v2ThemeColors(true), isDark: true, palette: paletteDark }) };
});

const SE = { width: 375, height: 667, scale: 2 };
/** iPhone's largest accessibility size, as React Native gives it. */
const LARGEST = 3.571;

let dims: jest.SpyInstance;
beforeEach(() => {
  dims = jest.spyOn(Dimensions, 'get').mockReturnValue({ ...SE, fontScale: LARGEST });
});
afterEach(() => {
  cleanup();
  dims.mockRestore();
  __setRevoBackendForTests(null);
});

const nothing = () => undefined;
const flush = async () => void (await act(async () => {}));
/** The text limits of every text in a view. */
const limits = (testID: string) =>
  within(screen.getByTestId(testID))
    .UNSAFE_getAllByType(Text)
    .map((t: { props: Record<string, unknown> }) => t.props.maxFontSizeMultiplier);
/** A view's height on an SE at the largest text, as its tree lays out. */
function heightAt(testID: string): number {
  const find = (n: any): HostNode | null => {
    if (!n || typeof n === 'string') return null;
    if (Array.isArray(n)) return n.map(find).find(Boolean) ?? null;
    return n.props?.testID === testID ? n : find(n.children ?? []);
  };
  return heightOf(find(screen.toJSON())!, SE.width - 32, LARGEST);
}

it.each(['Done', 'Cancel', 'Not now', 'Close', 'Later'])('[SHEET-3] a sheet’s foot bar ("%s") stops at 1.4 times: at most a ninth of an SE', async (label) => {
  render(
    <Sheet visible onClose={nothing} title="A sheet" footer={{ label, onPress: nothing, testID: 'foot' }}>
      <Text maxFontSizeMultiplier={1.4}>What it holds</Text>
    </Sheet>,
  );
  await flush();
  expect(limits('foot')).toEqual([1.4]);
  expect(heightAt('foot')).toBeLessThan(SE.height / 9);
});

it('[SHEET-3] a menu’s Cancel is the same bar', async () => {
  render(<ActionSheet visible onClose={nothing} title="A menu" actions={[{ key: 'one', label: 'One', onPress: nothing }]} />);
  await flush();
  expect(limits('sheet-cancel')).toEqual([1.4]);
});

it('[SHEET-3] a session’s Pages sheet: the rows pinned at its foot stop growing', async () => {
  render(
    <PagesSheet
      visible
      onClose={nothing}
      pages={[2, 3, 4]}
      done={new Set([2])}
      current={3}
      onJump={nothing}
      onToggle={nothing}
      onMarkAll={nothing}
      onUnmarkAll={nothing}
      onRate={nothing}
      onHelp={nothing}
    />,
  );
  await flush();
  expect(limits('session-pages-rate')).toEqual([1.4]);
  expect(limits('session-pages-help')).toEqual([1.4]);
});

it.each([null, 'Couldn’t turn Revo on. Check your connection and try again.'])(
  '[SHEET-3] Revo’s opt-in: what is under its scroll stops growing, and leaves most of an SE to what it says (error: %s)',
  async (error) => {
    render(<RevoOptIn onTurnOn={nothing} onNotNow={nothing} busy={false} error={error} />);
    await flush();
    for (const t of [...within(screen.getByTestId('revo-not-now')).UNSAFE_getAllByType(Text), screen.getByText(/Revo AI can make mistakes/), ...(error ? [screen.getByTestId('revo-optin-error')] : [])]) {
      expect(t.props.maxFontSizeMultiplier).toBe(1.4);
    }
    expect(heightAt('revo-optin-foot')).toBeLessThan(SE.height / 2);
  },
);

it('[SET-6] Revo’s memory switch is in the middle of its row', async () => {
  __setRevoBackendForTests(createMemoryRevoBackend({ optIn: true }));
  render(<RevoMemory uid="u" settings={{ optIn: true, memoryOn: true }} today="2026-11-29" onBack={nothing} />);
  await flush();
  expect(StyleSheet.flatten(screen.getByTestId('revo-memory-switch').props.style)).toMatchObject({ alignSelf: 'center' });
});
