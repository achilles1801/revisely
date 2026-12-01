// Moving round the sun, and Juz | Surah | Page (BEHAVIOUR.md ACT-54 to ACT-56; Majd, Nov 30 2026, of the sun in Dev: "the dots r so
// small that it's basically impossible to easily click through and navigate through the different surahs and what about juz vs surah vs
// page granularity?"): the real Activity, Coverage's page, Last revised and Settings of a Revisely Dev phone, against the emulators.
// What a finger lights: useSunMover.test, SunMoving.test; where everything is: properties/sunCut.

import type { ReactElement } from 'react';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { flatText } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';
import { setServerDoc, timestamp } from '../harness/serverDocs';

const TODAY = '2026-11-28';
const ago = (n: number) => new Date(Date.UTC(2026, 10, 28 - n)).toISOString().slice(0, 10);
const KEY = '@revisely_sun_move:v1';

const stack =
  (variant: 'dev' | null) =>
  (mods: Booted): ReactElement => {
    const { React, require: req } = mods;
    req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = variant;
    if (variant === 'dev') req<{ setActivityOneTabForTests: (on: boolean) => void }>('src/lib/release/activityOneTab').setActivityOneTabForTests(true);
    const { NavigationContainer } = req<any>('@react-navigation/native');
    const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
    const nav = req<{ navigation: { current: unknown } }>('./navRef');
    const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
    const Stack = createNativeStackNavigator();
    const h = React.createElement;
    const screens: [string, unknown][] = [
      ['Activity', req<any>('src/screens/activity/ActivityScreen').default],
      ['ActivitySection', req<any>('src/screens/activity/ActivitySectionScreen').default],
      ['LastRevised', req<any>('src/screens/activity/LastRevisedScreen').default],
      ['Settings', req<any>('src/screens/main/SettingsScreen').default],
      ...['Dashboard', 'ActiveRevision', 'ActivityAll', 'ActivityDay', 'ActivityMonth', 'Insights', 'QuranReader', 'Memorization'].map((n): [string, unknown] => [n, () => null]),
    ];
    return h(
      ReadingTimerProvider,
      null,
      h(
        NavigationContainer,
        { ref: (r: unknown) => (nav.navigation.current = r) },
        h(Stack.Navigator, { screenOptions: { headerShown: false, animation: 'none' } }, ...screens.map(([name, component]) => h(Stack.Screen, { key: name, name, component }))),
      ),
    );
  };

const HIDDEN = { includeHiddenElements: true } as const;
const top = (app: OpenApp, id: string, o: object = {}) => {
  const all = app.screen.queryAllByTestId(id, o);
  return all[all.length - 1];
};
const has = (app: OpenApp, id: string) => top(app, id, HIDDEN) != null;
const text = (app: OpenApp, id: string) => {
  const el = top(app, id, HIDDEN);
  return el ? plain(flatText(el)) : null;
};
const label = (app: OpenApp, id: string) => {
  const said = top(app, id)?.props.accessibilityLabel as string | undefined;
  return said == null ? null : plain(said);
};
const nav = (app: OpenApp) => app.mods.require<{ navigation: { current: any } }>('./navRef').navigation.current;
async function go(app: OpenApp, how: (n: any) => void): Promise<void> {
  await app.act(async () => how(nav(app)));
  await app.idle(50);
}
async function tap(app: OpenApp, id: string): Promise<void> {
  await app.until(() => top(app, id) != null, id);
  await app.act(async () => void app.mods.rtl.fireEvent.press(top(app, id)));
  await app.idle(50);
}
/** What is lit, as it is read out: told once it rests. */
async function lit(app: OpenApp, what: RegExp): Promise<string> {
  await app.until(() => what.test(label(app, 'sun-touched') ?? ''), `${what} (it is "${label(app, 'sun-touched')}", the sentence "${label(app, 'sun-words')}")`);
  return label(app, 'sun-touched')!;
}
/** The sheet acts once iOS reports it gone (SHEET-1), which the harness's Modal leaves to the test. */
async function choose(app: OpenApp, mode: string): Promise<void> {
  await tap(app, 'settings-sun-move');
  await tap(app, `sheet-action-${mode}`);
  await app.act(async () => {
    const { Modal } = app.mods.require<any>('react-native');
    app.screen.UNSAFE_queryAllByType(Modal).forEach((m: { props: { onDismiss?: () => void } }) => m.props.onDismiss?.());
  });
  await app.idle(50);
}

/** Juz 27 to 30 at 20 a day: round in 5 days. All of it revised 2 days ago, but Al-Hadid (Juz 27) 20 days ago. */
async function account(): Promise<{ phone: Phone; uid: string }> {
  setZone(ZONES.chicago);
  setNow('2026-06-01 12:00');
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(522, 604), user: { dailyPageCapacity: 20 } });
  const { uid } = app;
  await app.close();
  await markPreviewTester(uid);
  const hadid = pagesRange(538, 541);
  for (const [n, pages] of [
    [20, hadid],
    [2, pagesRange(522, 604).filter((p) => !hadid.includes(p))],
  ] as [number, number[]][]) {
    const day = ago(n);
    const at = `${day}T18:00:00.000Z`;
    await setServerDoc(`users/${uid}/revisions/m-${day}`, { id: `m-${day}`, uid, day, countsFor: day, occurredAt: Date.parse(at), source: 'manual', pages, skipped: [], assigned: [], minutes: null, recordings: [] });
    await Promise.all(pages.map((p) => setServerDoc(`users/${uid}/pages/${p}`, { lastRevisedAt: timestamp(at) })));
  }
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${TODAY} 09:00`);
  return { phone, uid };
}
async function open(phone: Phone, variant: 'dev' | null = 'dev'): Promise<OpenApp> {
  const app = await phone.open(stack(variant));
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  return app;
}
async function sun(app: OpenApp): Promise<void> {
  await go(app, (n) => n.navigate('Activity'));
  await tap(app, 'insights-row-coverage');
  await app.until(() => /late/.test(label(app, 'sun-words') ?? ''), 'the sun’s page');
}
const settings = async (app: OpenApp) => {
  await go(app, (n) => n.navigate('Settings', { page: 'testing' }));
  await app.until(() => has(app, 'settings-how-long'), 'Testing');
};

it('[ACT-54] [ACT-55] [ACT-30] by Juz until they choose: ‹ and › from what the sentence names, the words are Last revised’s, the list opens at the same cut, and it is kept', async () => {
  const { phone } = await account();
  let app = await open(phone);
  await sun(app);
  const sentence = label(app, 'sun-words');
  expect(sentence).toMatch(/^Al-Hadid is late/);
  expect(top(app, 'sun-cut-juz')!.props.accessibilityState).toMatchObject({ selected: true });

  // Al-Hadid is in Juz 27; the other three were revised two days ago.
  await tap(app, 'sun-next');
  await lit(app, /^Juz 27\. Revised 20 days ago\./);
  await tap(app, 'sun-next');
  await lit(app, /^Juz 28\. Revised 2 days ago\./);
  await tap(app, 'sun-previous');
  await lit(app, /^Juz 27\./);
  // It stays, whatever the time, and the sentence comes back with a tap on the ground.
  await app.idle(3000);
  expect(label(app, 'sun-touched')).toMatch(/^Juz 27\./);
  await tap(app, 'insights-coverage');
  expect(has(app, 'sun-touched')).toBe(false);
  expect(label(app, 'sun-words')).toBe(sentence);

  // The list: the juz, the longest wait first, with the same days.
  await tap(app, 'sun-list');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-row-juz-/).length > 0, 'Last revised, by juz');
  expect(app.screen.getAllByTestId(/^last-revised-row-juz-/)[0].props.testID).toBe('last-revised-row-juz-27');
  expect(label(app, 'last-revised-row-juz-27')).toMatch(/20 days ago/);
  await go(app, (n) => n.goBack());

  // By surah, from the same place; by page it is that surah's.
  await tap(app, 'sun-next');
  await lit(app, /^Juz 27\./);
  await tap(app, 'sun-cut-surah');
  await lit(app, /^Adh-Dhariyat\./);
  await tap(app, 'insights-coverage');
  await tap(app, 'sun-next');
  await lit(app, /^Al-Hadid\. Revised 20 days ago\./);
  await tap(app, 'sun-cut-page');
  // Its first page, which it shares with Al-Waqi'ah and which was revised with the rest.
  const { describePassage } = app.mods.require<{ describePassage: (pages: number[]) => string }>('src/lib/passages');
  const first = plain(describePassage([537])).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await lit(app, new RegExp(`^${first}\\. Revised 2 days ago\\.`));
  expect(label(app, 'sun-words')).toBeNull();
  await tap(app, 'insights-coverage');
  expect(label(app, 'sun-words')).toBe(sentence);
  await tap(app, 'sun-list');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-row-page-/).length > 0, 'Last revised, by page');
  await app.close();

  // Kept for the account, and it needs no connection.
  await phone.goOffline();
  app = await open(phone);
  await sun(app);
  await app.until(() => top(app, 'sun-cut-page')!.props.accessibilityState.selected === true, 'the cut that was kept');
  expect(label(app, 'sun-words')).toBe(sentence);
  await tap(app, 'sun-next');
  await lit(app, /\. Revised 20 days ago\./);
  await app.close();
});

it('[ACT-55] [ACT-56] [ACT-48] Testing picks how, at once and for the next start: Turning has a mark and no arrows; As before is the sun as it was', async () => {
  const { phone } = await account();
  let app = await open(phone);
  await sun(app);
  expect([has(app, 'sun-next'), has(app, 'sun-mark')]).toEqual([true, false]);
  await settings(app);
  expect(text(app, 'settings-sun-move')).toMatch(/Arrows/);
  await choose(app, 'turn');
  expect(text(app, 'settings-sun-move')).toMatch(/Turning/);
  await go(app, (n) => n.goBack());
  expect([has(app, 'sun-next'), has(app, 'sun-mark'), has(app, 'sun-cut')]).toEqual([false, true, true]);
  await app.close();

  app = await open(phone);
  await sun(app);
  await app.until(() => has(app, 'sun-mark'), 'the choice that was kept');
  // VoiceOver has it the same way.
  await app.act(async () => void app.mods.rtl.fireEvent(top(app, 'quran-sun'), 'accessibilityAction', { nativeEvent: { actionName: 'nextLate' } }));
  await lit(app, /^Juz 27\. Revised 20 days ago\./);
  await settings(app);
  await choose(app, 'before');
  await go(app, (n) => n.goBack());
  expect([has(app, 'sun-next'), has(app, 'sun-mark'), has(app, 'sun-cut')]).toEqual([false, false, false]);
  expect(top(app, 'quran-sun')!.props.accessibilityValue).toEqual({ text: 'Al-Hadid, 20 days, late' });
  await tap(app, 'sun-list');
  await app.until(() => app.screen.queryAllByTestId(/^last-revised-row-surah-/).length > 0, 'Last revised, by surah');
  await app.close();
});

it('[ACT-55] the store app has no choice of it and no sun, whatever the phone kept', async () => {
  const { phone } = await account();
  for (const kept of ['step', 'turn']) {
    phone.storage.set(KEY, kept);
    const app = await open(phone, null);
    await go(app, (n) => n.navigate('Settings', { page: 'testing' }));
    await app.idle(50);
    expect(has(app, 'settings-sun-move')).toBe(false);
    const { sunMove } = app.mods.require<{ sunMove: () => string }>('src/lib/release/sunMove');
    expect(sunMove()).toBe('before');
    await app.close();
  }
});
