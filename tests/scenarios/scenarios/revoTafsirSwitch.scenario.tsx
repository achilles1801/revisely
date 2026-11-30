// The switch for Revo's answers from the tafsir alone (REVO-48, Revisely Dev): config/app.revoTafsirOff, set on the server,
// with no update and no deploy. The real revoAsk reads it in the functions emulator and the real app reads it from
// Firestore; only the model is a stand-in (functions/src/emulator.ts), and every request sent to it is kept, so "answers
// nothing" is checked there too. Off is for everyone, so each scenario here holds the switch alone (harness/sharedSwitch).

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester, watchFunction } from '../harness/admin';
import { deleteServerFields, getServerDoc, listServerDocs, setServerDoc } from '../harness/serverDocs';
import { Home } from '../harness/screens';
import { Phone, type Booted, type OpenApp, revoMomentSeen } from '../harness/phone';
import { TAFSIR_SWITCH, takeTurnsWith } from '../harness/sharedSwitch';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));

// On again before the turn ends (afterEach run in the order written), and before each scenario, whatever the last run left.
afterEach(() => deleteServerFields('config/app', ['revoTafsirOff']));
takeTurnsWith(TAFSIR_SWITCH, 'alone');
beforeEach(() => deleteServerFields('config/app', ['revoTafsirOff']));

/** Home, the reader and Settings, with Revo over them. */
function stack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const { RevoHost } = req<any>('src/components/revo/RevoHost');
  const { navigationRef } = req<any>('src/navigation/navigationRef');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  const ref = (r: unknown) => {
    nav.navigation.current = r;
    navigationRef.current = r;
  };
  return h(
    ReadingTimerProvider,
    null,
    h(
      NavigationContainer,
      { ref },
      h(
        Stack.Navigator,
        { screenOptions: { headerShown: false, animation: 'none' } },
        h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default }),
        h(Stack.Screen, { name: 'QuranReader', component: req<any>('src/screens/read/QuranReaderScreen').default }),
        h(Stack.Screen, { name: 'Settings', component: req<any>('src/screens/main/SettingsScreen').default }),
        ...['ActiveRevision', 'PlanEdit', 'PlanDayEdit', 'Activity', 'ActivityAll', 'ActivityDay', 'Memorization', 'Insights'].map((name) =>
          h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
    h(RevoHost),
  );
}

const OFF = 'Tafsir answers are off for now.';

const tap = async (app: OpenApp, testID: string) => {
  await app.until(() => app.screen.queryByTestId(testID) != null, `${testID} to show`);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
};

async function go(app: OpenApp, name: string, params?: object): Promise<void> {
  const { navigation } = app.mods.require<{ navigation: { current: any } }>('./navRef');
  await app.act(async () => {
    navigation.current.navigate(name, params);
  });
  await app.idle(50);
}

async function ask(app: OpenApp, question: string) {
  await app.act(async () => {
    app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('revo-input'), question);
  });
  await tap(app, 'revo-send');
}

/** Closes Revo's sheet as VoiceOver's activate on its handle does. */
async function closeRevo(app: OpenApp) {
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId('revo-sheet-handle'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  });
  await app.until(() => app.screen.queryByTestId('revo-input') == null, 'Revo closed');
}

/** The phone reads config/app now, as it does at launch and back in front after ten minutes. */
async function phoneReadsTheSwitch(app: OpenApp) {
  const { refreshRevoRelease } = app.mods.require<{ refreshRevoRelease(force: boolean): Promise<void> }>('src/lib/revo/release');
  await app.act(() => refreshRevoRelease(true));
}

type Logged = { kind: string; at: number };
async function modelRequests(uid: string): Promise<string[]> {
  const docs = (await listServerDocs(`emulator/anthropic/accounts/${uid}/requests`)) as unknown as Logged[];
  return docs.sort((a, b) => Number(a.at) - Number(b.at)).map((r) => r.kind);
}
const counted = async (uid: string) => Number((await getServerDoc(`revoUsage/${uid}`))?.count ?? 0);

async function account(phone: Phone): Promise<string> {
  setZone(ZONES.amman);
  setNow('2026-11-30 10:00');
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true });
  revoMomentSeen(phone, uid);
  return uid;
}

// The question asked in Revo is about An-Naml 23–35 (the page file the emulator has).
const LOCATE = { 'revo-locate': [{ question: 'Why did she send a gift instead of answering?', text: '{"about_quran":true,"ayat":[{"surah":27,"from":23,"to":35}]}' }] };

it('[REVO-48] [REVO-45] switched off on the server, nothing is answered from the tafsir, on a phone that hasn’t read it yet either: one sentence, nothing asked of the model, not counted; the phone then hides Revo in the mushaf, and switched on again it answers', async () => {
  const phone = new Phone('phone');
  const uid = await account(phone);
  const app = await phone.open(stack);
  const asks = watchFunction('revoAsk');
  const { holdAyah } = require('../harness/pager') as { holdAyah: (s: number, a: number) => void };
  try {
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await go(app, 'QuranReader', { pageNumber: 379 });
    // On, as it is unless set.
    await app.until(() => app.screen.queryByTestId('reader-revo') != null, 'Revo at the page’s foot');

    // Off while the phone still shows the R: the starter, then a question typed about the page, then one about an ayah.
    await setServerDoc('config/app', { revoTafsirOff: true });
    await tap(app, 'reader-revo');
    await tap(app, 'revo-chip-What’s happening here?');
    await app.until(() => app.screen.queryAllByText(OFF).length === 1, 'the sentence');
    await ask(app, 'Why did she send a gift instead of answering?');
    await app.until(() => app.screen.queryAllByText(OFF).length === 2, 'the sentence again');
    expect(app.screen.queryByTestId('revo-tafsir-sources')).toBeNull();
    expect(app.screen.queryByTestId('revo-tafsir-offer')).toBeNull();
    await closeRevo(app);
    await app.act(async () => holdAyah(27, 35));
    await tap(app, 'verse-menu-askRevo');
    await tap(app, 'revo-chip-What does this ayah mean?');
    await app.until(() => app.screen.queryAllByText(OFF).length === 1, 'the sentence about the ayah');
    await closeRevo(app);
    // The three reached the function, which asked the model nothing and counted nothing.
    expect(asks.calls).toBe(3);
    expect(asks.sent.every((s) => (s as { quran?: unknown }).quran != null)).toBe(true);
    expect(await modelRequests(uid)).toEqual([]);
    expect(await counted(uid)).toBe(0);

    // Once the phone has read it, neither the R nor Ask Revo shows.
    await phoneReadsTheSwitch(app);
    await app.until(() => app.screen.queryByTestId('reader-revo') == null, 'Revo gone from the page’s foot');
    await app.act(async () => holdAyah(27, 35));
    await app.until(() => app.screen.queryByTestId('verse-menu-play') != null, 'the verse menu');
    expect(app.screen.queryByTestId('verse-menu-askRevo')).toBeNull();
    // Closed with VoiceOver's escape, the page's foot is there, without the R.
    await app.act(async () => {
      app.mods.rtl.fireEvent(app.screen.getByTestId('verse-menu'), 'accessibilityEscape');
    });
    await app.until(() => app.screen.queryByTestId('reader-quiet-footer') != null, 'the verse menu closed');
    expect(app.screen.queryByTestId('reader-revo')).toBeNull();

    // On again: the R is back, and the answer comes from the tafsir.
    await deleteServerFields('config/app', ['revoTafsirOff']);
    await phoneReadsTheSwitch(app);
    await app.until(() => app.screen.queryByTestId('reader-revo') != null, 'Revo back at the page’s foot');
    await tap(app, 'reader-revo');
    await tap(app, 'revo-chip-What’s happening here?');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');
    expect(await modelRequests(uid)).toEqual(['revo-tafsir']);
    expect(await counted(uid)).toBe(1);
  } finally {
    asks.restore();
    await app.close();
  }
});

it('[REVO-48] [REVO-44] switched off in the middle of a conversation the books answered in, what is asked next there gets the sentence, though the words alone don’t say it’s about the Qur’an', async () => {
  const phone = new Phone('phone');
  const uid = await account(phone);
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, { replies: LOCATE });
  const app = await phone.open(stack);
  const asks = watchFunction('revoAsk');
  try {
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await new Home(app).ready();
    await tap(app, 'revo-button');
    await app.until(() => app.screen.queryByTestId('revo-input') != null, 'the chat');
    await ask(app, 'Why did she send a gift instead of answering?');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');
    expect(await modelRequests(uid)).toEqual(['revo-locate', 'revo-tafsir']);

    // The step that finds a question's ayat sees only its words, and these aren't about the Qur'an (the stand-in's own reply).
    await setServerDoc('config/app', { revoTafsirOff: true });
    await setServerDoc(`emulator/anthropic/accounts/${uid}`, { replies: {} });
    await ask(app, 'And what happened next?');
    await app.until(() => app.screen.queryAllByText(OFF).length === 1, 'the sentence');
    expect(asks.calls).toBe(2);
    expect(await modelRequests(uid)).toEqual(['revo-locate', 'revo-tafsir']);
    expect(await counted(uid)).toBe(1);
    // The answer from before stays as it was.
    expect(app.screen.getByTestId('revo-tafsir-source-ibnKathir')).toBeTruthy();
  } finally {
    asks.restore();
    await app.close();
  }
});

it('[REVO-48] [REVO-46] [REVO-47] off, Revo answers everything else: a question about the Qur’an typed from Home gets the sentence, the next one in the same conversation its answer; the greeting offers no tafsir, and Settings no tafsir rows', async () => {
  const phone = new Phone('phone');
  const uid = await account(phone);
  await setServerDoc('config/app', { revoTafsirOff: true });
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, { replies: LOCATE });
  const app = await phone.open(stack);
  const asks = watchFunction('revoAsk');
  try {
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await new Home(app).ready();
    await phoneReadsTheSwitch(app);
    await tap(app, 'revo-button');
    await app.until(() => app.screen.queryByTestId('revo-greeting') != null, 'the greeting');
    expect(app.screen.queryByText(/what the tafsir says/)).toBeNull();
    expect(app.screen.queryByTestId('revo-chip-What does the tafsir say?')).toBeNull();

    // About the Qur'an: its ayat are found (so it gets the sentence, not a guess), and no book is asked.
    await ask(app, 'Why did she send a gift instead of answering?');
    await app.until(() => app.screen.queryAllByText(OFF).length === 1, 'the sentence');
    expect(await modelRequests(uid)).toEqual(['revo-locate']);
    expect(await counted(uid)).toBe(0);

    // Anything else, in the same conversation: answered, and counted, as always.
    await setServerDoc(`emulator/anthropic/accounts/${uid}`, { replies: {} });
    await ask(app, 'How was my week?');
    await app.until(() => asks.results.length === 2, 'the answer');
    expect((asks.results[1] as { result: { reply: { text: string } } }).result.reply.text).not.toBe(OFF);
    expect(await modelRequests(uid)).toEqual(['revo-locate', 'revo-locate', 'revo-ask']);
    expect(await counted(uid)).toBe(1);
    expect(app.screen.queryByTestId('revo-tafsir-sources')).toBeNull();
    await closeRevo(app);

    // Settings → Revo AI: Revo's own rows, neither In the mushaf nor Tafsir, and no word of the tafsirs at the foot.
    await go(app, 'Settings', { page: 'revo' });
    await app.until(() => app.screen.queryByTestId('revo-settings-row') != null, 'Revo’s settings');
    expect(app.screen.getByTestId('settings-revo-moment')).toBeTruthy();
    expect(app.screen.queryByTestId('revo-mushaf-row')).toBeNull();
    expect(app.screen.queryByTestId('settings-revo-tafsir')).toBeNull();
    expect(app.screen.queryByText(/tafsir/i)).toBeNull();
    // Back on: both rows, with no restart.
    await deleteServerFields('config/app', ['revoTafsirOff']);
    await phoneReadsTheSwitch(app);
    await app.until(() => app.screen.queryByTestId('settings-revo-tafsir') != null && app.screen.queryByTestId('revo-mushaf-row') != null, 'the tafsir rows');
  } finally {
    asks.restore();
    await app.close();
  }
});
