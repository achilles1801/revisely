// Settings' rows on every phone and at every text size (BEHAVIOUR.md SET-6; Majd, Nov 29 2026: boards 3 and 14 of the
// redesign audit, "build"). Found by the audit's captures: a switch up to 23 points above its icon (run 46252462668, an
// iPhone 17 Pro Max), and at the largest text on an SE "Rev / isio / n" with "20 pa…" beside it (run 46264912945).
// The real Settings, every page, as Revisely Dev with Recite and as the store app, against the emulators.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Phone, type Booted, type OpenApp } from '../harness/phone';
import { lineWidth, type HostNode } from '../../../jest/staticFit';

jest.mock('../../../src/lib/recite/micSource', () => ({
  ...jest.requireActual('../../../src/lib/recite/micSource'),
  isMicStreamAvailable: () => true,
}));

const stack = (variant: 'dev' | null) => (mods: Booted): ReactElement => {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = variant;
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  return h(
    NavigationContainer,
    { ref: (r: unknown) => (nav.navigation.current = r) },
    h(
      Stack.Navigator,
      { screenOptions: { headerShown: false, animation: 'none' } },
      h(Stack.Screen, { name: 'Start', component: () => null }),
      h(Stack.Screen, { name: 'Settings', component: req<any>('src/screens/main/SettingsScreen').default }),
    ),
  );
};

const SE = { width: 375, height: 667, scale: 2 };
const PRO_MAX = { width: 440, height: 956, scale: 3 };
/** iPhone's largest accessibility size, as React Native gives it. */
const LARGEST = 3.571;

async function textSize(app: OpenApp, phone: typeof SE, fontScale: number): Promise<void> {
  const { Dimensions } = app.mods.require<any>('react-native');
  await app.act(async () => {
    Dimensions.set({ window: { ...phone, fontScale }, screen: { ...phone, fontScale } });
  });
}

const PAGES = [null, 'account', 'accountDetails', 'revision', 'reminders', 'prayer', 'mushaf', 'revo', 'storage', 'appearance', 'help', 'about', 'testing'] as const;

/** Opens one page of Settings and gives its scroll's host tree (null when this account has no such page). */
async function page(app: OpenApp, name: (typeof PAGES)[number]): Promise<HostNode | null> {
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => {
    nav.current.reset({ index: 1, routes: [{ name: 'Start' }, { name: 'Settings', params: name ? { page: name } : undefined }] });
  });
  const scroll = name ? `settings-${name}-scroll` : 'settings-scroll';
  await app.until(() => app.screen.queryByTestId(scroll) != null, scroll);
  await app.idle(30);
  const find = (n: any): HostNode | null => {
    if (!n || typeof n === 'string') return null;
    if (Array.isArray(n)) return n.map(find).find(Boolean) ?? null;
    if (n.props?.testID === scroll) return n;
    return find(n.children ?? []);
  };
  return find(app.screen.toJSON());
}

const all = (node: HostNode, type: RegExp): HostNode[] => [
  ...(type.test(node.type) ? [node] : []),
  ...(node.children ?? []).flatMap((c) => (typeof c === 'string' ? [] : all(c, type))),
];
const textOf = (n: HostNode | string): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''));
/** An icon: the tests' Ionicons draw its name in brackets, as text. */
const isPicture = (n: HostNode) => /^\[[a-z0-9-]+\]$/.test(textOf(n));

async function open(variant: 'dev' | null): Promise<OpenApp> {
  setZone(ZONES.amman);
  setNow('2026-11-29 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 110), user: { dailyPageCapacity: 10, name: 'Abd al-Rahman al-Khawaldeh' } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  app = await phone.open(stack(variant));
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  return app;
}

describe.each([
  ['Revisely Dev', 'dev'],
  ['the store app', null],
] as const)('Settings’ rows in %s (SET-6)', (_app, variant) => {
  it('[SET-6] a switch is in the middle of its row on every page, at every text size', async () => {
    const app = await open(variant);
    const { StyleSheet } = app.mods.require<any>('react-native');
    let switches = 0;
    for (const size of [1, LARGEST]) {
      await textSize(app, PRO_MAX, size);
      for (const name of PAGES) {
        const tree = await page(app, name);
        for (const s of tree ? all(tree, /Switch/) : []) {
          switches++;
          expect([name, StyleSheet.flatten(s.props.style)?.alignSelf]).toEqual([name, 'center']);
        }
      }
    }
    expect(switches).toBeGreaterThan(10);
    await app.close();
  });

  it('[SET-6] at the largest text on an SE, every page’s text stops growing, and no name is cut or broken inside a word', async () => {
    const app = await open(variant);
    const { StyleSheet } = app.mods.require<any>('react-native');
    await textSize(app, SE, LARGEST);
    let names = 0;
    const wrong: string[] = [];
    for (const name of PAGES) {
      const tree = await page(app, name);
      for (const text of tree ? all(tree, /^Text$/) : []) {
        const words = textOf(text);
        if (isPicture(text) || !words.trim()) continue;
        names++;
        const cap = text.props.maxFontSizeMultiplier;
        if (!(typeof cap === 'number' && cap >= 1 && cap <= 1.6)) {
          wrong.push(`${name ?? 'first level'}: "${words}" grows without a limit`);
          continue;
        }
        const style = StyleSheet.flatten(text.props.style) ?? {};
        // The widest word beside a switch (the gutters, the icon's 40, the switch's 80): whole on one line.
        const room = SE.width - 2 * 16 - 40 - 80;
        for (const word of words.split(/\s+/)) {
          if (word.includes('@')) continue; // An email has no words: it takes two lines.
          if (lineWidth(word, (style.fontSize ?? 14) * cap, style.fontWeight) > room) wrong.push(`${name ?? 'first level'}: "${word}" is wider than its line`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(names).toBeGreaterThan(40);
    await app.close();
  });

  it('[SET-6] the value is beside its name at the usual size, and under it, whole, at large text', async () => {
    const app = await open(variant);
    const value = (tree: HostNode) => all(tree, /^Text$/).find((t) => textOf(t) === '10 pages a day')!;
    /** The row of the tree whose children hold both the name and the value. */
    const together = (node: HostNode): HostNode | null => {
      const kids = (node.children ?? []).filter((c): c is HostNode => typeof c !== 'string');
      const deeper = kids.map(together).find(Boolean);
      if (deeper) return deeper;
      const words = all(node, /^Text$/).map(textOf);
      return words.includes('Revision') && words.includes('10 pages a day') ? node : null;
    };
    const { StyleSheet } = app.mods.require<any>('react-native');
    const direction = (tree: HostNode) => StyleSheet.flatten(together(tree)!.props.style)?.flexDirection ?? 'column';

    await textSize(app, SE, 1);
    let tree = (await page(app, null))!;
    expect(direction(tree)).toBe('row');
    expect(value(tree).props.numberOfLines).toBe(1);

    // iPhone's text slider at its largest (1.353), then the largest accessibility size.
    for (const size of [1.353, LARGEST]) {
      await textSize(app, SE, size);
      tree = (await page(app, null))!;
      expect([size, direction(tree)]).toEqual([size, 'column']);
      expect(value(tree).props.numberOfLines).toBeUndefined();
    }
    await app.close();
  });

  it('[SET-6] Keep daily amount says what it does in one short line, on and off', async () => {
    const app = await open(variant);
    await textSize(app, PRO_MAX, 1);
    const line = () => app.screen.getByTestId('carry-over-explainer');
    await page(app, 'revision');
    expect(textOf(line().props.children)).toBe('Missed pages you add move your plan back');
    await app.act(async () => {
      app.mods.rtl.fireEvent(app.screen.getByLabelText('Keep daily amount'), 'valueChange', false);
    });
    await app.until(() => app.app.user?.carryOverMode === 'add', 'the choice to be kept');
    await page(app, 'revision');
    expect(textOf(line().props.children)).toBe('Missed pages you add go on top of today');
    // Both fit one line of Majd's phone: the gutters, the icon's 40, the gap and the switch.
    for (const words of ['Missed pages you add move your plan back', 'Missed pages you add go on top of today']) {
      expect(lineWidth(words, 13)).toBeLessThanOrEqual(PRO_MAX.width - 2 * 16 - 40 - 80);
    }
    await app.close();
  });
});

it('[SET-8] Mushaf and Recite says who hears a take once; Spot tests’ rows have icons, the accent’s pill and whole values', async () => {
  const app = await open('dev');
  const { StyleSheet } = app.mods.require<any>('react-native');
  const { paletteV2 } = app.mods.require<any>('src/theme/v2');
  await textSize(app, SE, 1);
  const tree = (await page(app, 'mushaf'))!;
  const words = all(tree, /^Text$/).map(textOf);
  expect(words.filter((w) => /nobody listens/.test(w))).toEqual(['Marking mistakes is AI and can make mistakes. Recordings are checked by software; nobody listens.']);
  // Help improve mistake detection is offered here, and says only what it does.
  expect(words).toContain('Your recitations and their results help train it');

  // Each of Spot tests' rows begins with its icon, as every row does.
  const names = ['How far (pages)', 'Where from', 'Show progress'];
  expect(names.map((n) => /^\[[a-z-]+\]$/.test(words[words.indexOf(n) - 1] ?? ''))).toEqual([true, true, true]);

  // The chosen pill: the accent's fill and its own ink, as the switches and Theme's pills.
  const pill = app.screen.getByLabelText('1, selected');
  const palettes = [true, false].map((dark) => paletteV2(dark, 'indigo'));
  expect(palettes.map((p) => p.primary)).toContain(StyleSheet.flatten(pill.props.style).backgroundColor);
  expect(palettes.map((p) => p.text)).not.toContain(StyleSheet.flatten(pill.props.style).backgroundColor);

  // Where from's name and value fit one line of an SE: the gutters, the icon's 40, a gap, the gap and chevron.
  expect(app.screen.getByTestId('settings-test-where').props.accessibilityLabel).toBe('Where from, All you’ve memorized');
  expect(lineWidth('Where from', 15) + lineWidth('All you’ve memorized', 15)).toBeLessThanOrEqual(SE.width - 2 * 16 - 40 - 16 - 32);
  await app.close();
});
