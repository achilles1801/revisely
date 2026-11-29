// The player's ▶ and the mic beside it are one colour (BEHAVIOUR.md, READ-3): in dark, Play was the accent's lighter text
// colour beside an indigo mic. The real session screen, opened from Home, in Revisely Dev (the mic is Recite's), in both
// themes, against the emulators.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home, homeStack } from '../harness/screens';
import { Phone } from '../harness/phone';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));
jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
  startMicStream: jest.fn(async () => ({ stop: jest.fn(async () => undefined) })),
}));
// The checker sleeps on Cloud Run; nothing here reaches it.
jest.mock('../../../src/lib/reciteCheck/service', () => ({ ...jest.requireActual('../../../src/lib/reciteCheck/service'), warmUpReciteCheck: jest.fn() }));

/** The colour a round button is filled with: its own, or the disc's inside it. */
function fillOf(node: { props: { style?: unknown }; findAll: (f: () => boolean) => { props: { style?: unknown } }[] }): string | undefined {
  const { StyleSheet } = jest.requireActual('react-native');
  for (const n of [node, ...node.findAll(() => true)]) {
    const bg = StyleSheet.flatten(n.props.style)?.backgroundColor;
    if (bg) return bg as string;
  }
  return undefined;
}

it('[READ-3] in light and in dark, a session’s Play is filled as the mic beside it', async () => {
  setZone(ZONES.kolkata);
  setNow('2026-11-29 20:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await markPreviewTester(setup.uid);
  await setup.until(() => setup.app.user?.previewTester === true, 'the account to be a tester');
  await setup.close();

  setNow('2026-11-29 21:00');
  for (const theme of ['light', 'dark'] as const) {
    const app = await phone.open(homeStack);
    const { THEME_KEY } = app.mods.require('src/context/ThemeContext');
    const storage = app.mods.require('@react-native-async-storage/async-storage');
    await (storage.default ?? storage).setItem(THEME_KEY, theme);
    await app.close();

    const again = await phone.open(homeStack);
    const home = new Home(again);
    await home.ready();
    const session = await home.startSession();
    await session.tapPage();
    await again.until(() => again.screen.queryByTestId('recite-mic') != null, 'the mic in the controls');
    const { paletteV2 } = again.mods.require('src/theme/v2');
    const mic = fillOf(again.screen.getByTestId('recite-mic', { includeHiddenElements: true }));
    const play = fillOf(again.screen.getByTestId('player-play-page', { includeHiddenElements: true }));
    expect(mic).toBe(paletteV2(theme === 'dark', 'indigo').primary);
    expect(play).toBe(mic);
    await session.back();
    await again.close();
  }
});
