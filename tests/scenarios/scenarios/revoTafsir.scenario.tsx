// Revo's answers from the tafsir (REVO-44, Revisely Dev; Majd, Nov 26 2026: "all answers MUST stem from those tafseer
// books"). The real revoAsk runs in the functions emulator against the real page file for An-Naml 23–35
// (functions/test-recordings/tafsir/p379.json); only the model is a stand-in (functions/src/emulator.ts): the step that
// finds the ayat answers An-Naml 23–35, and the answer cites the documents the server really sent.

import { readFileSync } from 'fs';
import { join } from 'path';
import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester, watchFunction } from '../harness/admin';
import { getServerDoc, listServerDocs, setServerDoc } from '../harness/serverDocs';
import { Home } from '../harness/screens';
import { Phone, type Booted, type OpenApp, revoMomentSeen } from '../harness/phone';
import { TAFSIR_SWITCH, takeTurnsWith } from '../harness/sharedSwitch';

jest.mock('../../../src/lib/variant', () => ({ ...jest.requireActual('../../../src/lib/variant'), isDevVariant: () => true }));

// Not while revoTafsirSwitch.scenario has the answers switched off for everyone (REVO-48).
takeTurnsWith(TAFSIR_SWITCH, 'shared');

function revoStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const Dashboard = req<any>('src/screens/main/DashboardScreen').default;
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
        h(Stack.Screen, { name: 'Dashboard', component: Dashboard }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'Activity', 'ActivityAll', 'ActivityDay', 'Memorization', 'Insights', 'QuranReader'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
    h(RevoHost),
  );
}

const tap = async (app: OpenApp, testID: string) => {
  await app.until(() => app.screen.queryByTestId(testID) != null, `${testID} to show`);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
};

async function ask(app: OpenApp, question: string) {
  await app.act(async () => {
    app.mods.rtl.fireEvent.changeText(app.screen.getByTestId('revo-input'), question);
  });
  await tap(app, 'revo-send');
}

type Logged = { kind: string; problems: string[]; messages: { role: string; content: unknown }[]; stream?: boolean };
const documentTitles = (r: Logged) => (r.messages[0].content as { type: string; title?: string }[]).filter((b) => b.type === 'document').map((b) => b.title);
async function modelRequests(uid: string): Promise<Logged[]> {
  const docs = await listServerDocs(`emulator/anthropic/accounts/${uid}/requests`);
  return docs.sort((a, b) => Number(a.at) - Number(b.at)) as unknown as Logged[];
}

it('[REVO-44] [REVO-47] a question about the Qur’an asked in Revo (Revisely Dev): the ayat are found, the answer comes only from the book everyone starts with (Ibn Kathir), its own words under it, the passage on a tap, and it counts as a question', async () => {
  setZone(ZONES.amman);
  setNow('2026-11-26 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true });
  revoMomentSeen(phone, uid);
  // Where the question is: An-Naml 23–35 (the page file the emulator has). The answer is the stand-in's own.
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
    replies: { 'revo-locate': [{ question: 'Why did she send a gift instead of answering?', text: '{"about_quran":true,"ayat":[{"surah":27,"from":23,"to":35}]}' }] },
  });

  const asks = watchFunction('revoAsk');
  try {
    app = await phone.open(revoStack);
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await new Home(app).ready();
    await tap(app, 'revo-button');
    await app.until(() => app.screen.queryByTestId('revo-input') != null, 'the chat');

    await ask(app, 'Why did she send a gift instead of answering?');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');

    // The answer first (the recorded reply, functions/test-recordings/anthropic/revo-tafsir.json, from Ibn Kathir alone),
    // then the book's own words: its Arabic (as the book has it) with Revo's English, labelled, and its own English words.
    expect(app.screen.getByText(/she feared that fighting Sulayman would bring ruin on her people/)).toBeTruthy();
    expect(app.screen.getByText('From the tafsir')).toBeTruthy();
    expect(app.screen.getByTestId('revo-tafsir-source-ibnKathir')).toBeTruthy();
    expect(app.screen.getByTestId('revo-tafsir-source-ibnKathirEn')).toBeTruthy();
    expect(app.screen.queryByTestId('revo-tafsir-source-saadi')).toBeNull();
    expect(app.mods.rtl.within(app.screen.getByTestId('revo-tafsir-source-ibnKathirEn')).getByText(/She understood how gift-giving has a good effect on people/)).toBeTruthy();
    expect(app.screen.getAllByText(/Revo’s translation/).length).toBe(1);
    // Ibn Kathir's Arabic keeps the book's harakat.
    const arabic = app.mods.rtl.within(app.screen.getByTestId('revo-tafsir-source-ibnKathir')).queryAllByText(/.+/).map((e: { props: { children: unknown } }) => String(e.props.children));
    expect(arabic.some((text: string) => text.replace(/[\u064B-\u0652]/g, '').replace(/^… /, '').startsWith('قال الحسن البصري') && /[\u064B-\u0652]/.test(text))).toBe(true);
    // Nothing to offer: the book answered.
    expect(app.screen.queryByTestId('revo-tafsir-offer')).toBeNull();

    // A tap shows the passage around the words.
    expect(app.screen.queryByTestId('revo-tafsir-passage')).toBeNull();
    await tap(app, 'revo-tafsir-source-ibnKathir');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-passage') != null, 'the passage');

    // The server found the ayat, then sent the chosen book (with its English) as documents with citations on, and no
    // structured output; no other book's words.
    const requests = await modelRequests(uid);
    expect(requests.map((r) => r.kind)).toEqual(['revo-locate', 'revo-tafsir']);
    expect(requests.every((r) => r.problems.length === 0)).toBe(true);
    expect(documentTitles(requests[1])).toEqual(['Tafsir Ibn Kathir', 'Tafsir Ibn Kathir (English, abridged)']);
    const blocks = requests[1].messages[0].content as { type: string; title?: string; citations?: { enabled: boolean } }[];
    const docs = blocks.filter((b) => b.type === 'document');
    expect(docs.every((d) => d.citations?.enabled === true)).toBe(true);

    // It counted as one of the day's 20 questions.
    expect(asks.calls).toBe(1);
    expect(await getServerDoc(`revoUsage/${uid}`)).toMatchObject({ day: '2026-11-26', count: 1 });

    // Revisely Dev took the answer as it was written: the model streamed it, and its pieces reached the phone in order,
    // adding up to the answer kept (the books' words come with the finished one).
    expect(requests[1].stream).toBe(true);
    const pieces = (asks.streams[0] ?? []) as { text: string }[];
    expect(pieces.length).toBeGreaterThan(1);
    const kept = (asks.results[0] as { result: { reply: { text: string } } }).result.reply.text;
    expect(pieces.map((p) => p.text).join('').trim()).toBe(kept);
  } finally {
    asks.restore();
    await app.close();
  }
});

it('[REVO-44] the books’ words are sent as whole sentences with the gaps marked, and the quote under an answer is the words it cited, with their own ayat, also when the citation starts with the last words of the passage before', async () => {
  setZone(ZONES.amman);
  setNow('2026-11-26 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true });
  revoMomentSeen(phone, uid);
  // The first citation starts with the end of Ibn Kathir's passage on 22–26 and, past the gap marked after it, holds his
  // words on 32–35; the second stays inside one piece of the English.
  const across: [number, number] = [317, 498];
  const inside: [number, number] = [453, 681];
  const cite = (doc: number, title: string, [start, end]: [number, number]) => [
    { type: 'char_location', cited_text: '', document_index: doc, document_title: title, start_char_index: start, end_char_index: end },
  ];
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
    replies: {
      'revo-locate': [{ question: 'Why did she send a gift instead of answering?', text: '{"about_quran":true,"ayat":[{"surah":27,"from":23,"to":35}]}' }],
      'revo-tafsir': {
        content: [
          { type: 'text', text: 'She asked her chiefs what to do.\n\n' },
          { type: 'text', text: 'Ibn Kathir says she read them the letter and asked for their advice.', citations: cite(0, 'Tafsir Ibn Kathir', across) },
          { type: 'text', text: ' The English says she understood how a gift works on people.', citations: cite(1, 'Tafsir Ibn Kathir (English, abridged)', inside) },
        ],
      },
    },
  });
  try {
    app = await phone.open(revoStack);
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await new Home(app).ready();
    await tap(app, 'revo-button');
    await app.until(() => app.screen.queryByTestId('revo-input') != null, 'the chat');
    await ask(app, 'Why did she send a gift instead of answering?');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');

    // The documents really sent: the places above are where the test says they are.
    const requests = await modelRequests(uid);
    const docs = (requests[1].messages[0].content as { type: string; source?: { data: string } }[]).filter((b) => b.type === 'document').map((b) => b.source!.data);
    expect(docs[0].slice(...across)).toMatch(/^.{0,25}\.\n\n\[…\]\n\nلما قرأت عليهم كتاب سليمان استشارتهم[\s\S]*وتشيرون\.$/);
    // Whole sentences: nothing sent stops at "he said:" before other words (the first passage did, at "كما قال تعالى:").
    expect(docs.join('\n\n[…]\n\n').split('[…]').map((x) => x.trim()).filter((x) => /:$/.test(x))).toEqual([]);
    expect(docs[1].slice(...inside)).toMatch(/^She understood how gift-giving/);

    const { within } = app.mods.rtl;
    // As read: no harakat, and no marks for direction or for keeping words on one line.
    const shown = (book: string) =>
      within(app.screen.getByTestId(`revo-tafsir-source-${book}`))
        .queryAllByText(/.+/)
        .map((e: { props: { children: unknown } }) => String(e.props.children).replace(/[\u064B-\u0652\u0670\u200E\u200F\u2060\u2066-\u2069]/g, '').replace(/[\u00A0\u202F]/g, ' ').replace(/\u2011/g, '-'));
    const arabic = shown('ibnKathir');
    expect(arabic.some((text: string) => text.startsWith('… لما قرأت عليهم كتاب سليمان') && text.endsWith('وتشيرون.'))).toBe(true);
    expect(arabic.some((text: string) => /فصلت/.test(text))).toBe(false);
    expect(arabic).toContain('An-Naml 32–35');
    expect(shown('ibnKathirEn').some((text: string) => text.startsWith('“She understood how gift-giving has a good effect on people'))).toBe(true);
  } finally {
    await app.close();
  }
});

it('[REVO-49] an answer that states a ruling, and the wrong way round: al-Ma’idah 34 as Haiku wrote it on Nov 30 2026 never reaches the phone, neither while it is written nor kept; the book’s own words do, and the line that says whom to ask', async () => {
  setZone(ZONES.amman);
  setNow('2026-11-30 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true, tafsirBooks: ['saadi'] });
  revoMomentSeen(phone, uid);
  // The recorded answer, word for word (functions/test-recordings/tafsir/maidah-34.json), about the ayat of page 113.
  const recorded = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'functions', 'test-recordings', 'tafsir', 'maidah-34.json'), 'utf8')) as {
    replies: { haiku: { content: Parameters<typeof setServerDoc>[1][string] } };
  };
  const said = JSON.stringify(recorded.replies.haiku.content);
  expect(said).toContain('does not free them from God');
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
    replies: { 'revo-locate': [{ question: 'What is said of those who wage war on God and His Messenger?', text: '{"about_quran":true,"ayat":[{"surah":5,"from":32,"to":36}]}' }], 'revo-tafsir': { content: recorded.replies.haiku.content } },
  });
  const ruling = /repent|God.s right|overpower|power over them/i;
  const asks = watchFunction('revoAsk');
  try {
    app = await phone.open(revoStack);
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await new Home(app).ready();
    await tap(app, 'revo-button');
    await app.until(() => app.screen.queryByTestId('revo-input') != null, 'the chat');
    await ask(app, 'What is said of those who wage war on God and His Messenger?');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');

    // Its first paragraph, the one that answers, states it: the line and the book's words are all that stays.
    expect(app.screen.queryByText(/killing a person without right/)).toBeNull();
    expect(app.screen.getByText('What the book says on this includes rulings, which Revo leaves to a qualified teacher. Its own words are below.')).toBeTruthy();
    expect(app.screen.queryByText(ruling)).toBeNull();
    // al-Sa'di's own words, with no English of Revo's under them.
    const { within } = app.mods.rtl;
    const source = within(app.screen.getByTestId('revo-tafsir-source-saadi'));
    const shown = source.queryAllByText(/.+/).map((e: { props: { children: unknown } }) => String(e.props.children).replace(/[\u064B-\u0652]/g, ''));
    expect(shown.some((text: string) => text.includes('كتبنا على بني إسرائيل') || text.includes('كتبنا على بنى إسرائيل'))).toBe(true);
    expect(source.queryByText(/Revo’s translation/)).toBeNull();

    // Nothing of it while the answer was being written, nor in what is kept.
    expect((asks.streams[0] as { text: string }[]).map((p) => p.text).join('')).not.toMatch(ruling);
    const kept = (asks.results[0] as { result: { chatId: string; reply: { text: string } } }).result;
    expect(kept.reply.text).not.toMatch(ruling);
    const stored = await listServerDocs(`users/${uid}/revoChats/${kept.chatId}/messages`);
    expect(stored.length).toBe(2);
    expect(JSON.stringify(stored.map((m) => [m.text, (m.sources as { said: string }[] | undefined)?.map((x) => x.said)]))).not.toMatch(ruling);
  } finally {
    asks.restore();
    await app.close();
  }
});

it("[REVO-44] a question that isn't about the Qur'an is answered as before, with no tafsir", async () => {
  setZone(ZONES.amman);
  setNow('2026-11-26 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true });
  revoMomentSeen(phone, uid);
  try {
    app = await phone.open(revoStack);
    await new Home(app).ready();
    await tap(app, 'revo-button');
    await app.until(() => app.screen.queryByTestId('revo-input') != null, 'the chat');
    await ask(app, 'How was my week?');
    await app.until(() => app.screen.queryAllByTestId('revo-answer').length > 0, 'the answer');
    expect(app.screen.queryByTestId('revo-tafsir-sources')).toBeNull();
    // The step that finds the ayat said it isn't about the Qur'an (the stand-in's own reply), so Revo answered as always.
    expect((await modelRequests(uid)).map((r) => r.kind)).toEqual(['revo-locate', 'revo-ask']);
  } finally {
    await app.close();
  }
});

/** Home, the reader and Revo, as MainNavigator mounts Revo over the screens. */
function readerRevoStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const Dashboard = req<any>('src/screens/main/DashboardScreen').default;
  const Reader = req<any>('src/screens/read/QuranReaderScreen').default;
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
        h(Stack.Screen, { name: 'Dashboard', component: Dashboard }),
        h(Stack.Screen, { name: 'QuranReader', component: Reader }),
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'Activity', 'ActivityAll', 'ActivityDay', 'Memorization', 'Insights'].map((name) =>
          h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
    h(RevoHost),
  );
}

type Nav = { navigation: { current: { navigate: (name: string, params?: object) => void } } };

/** Closes Revo's sheet as VoiceOver's activate on its handle does. */
async function closeRevo(app: OpenApp) {
  await app.act(async () => {
    app.mods.rtl.fireEvent(app.screen.getByTestId('revo-sheet-handle'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
  });
  await app.until(() => app.screen.queryByTestId('revo-input') == null, 'Revo closed');
}

it('[REVO-45] [REVO-25] [REVO-44] Revo in the mushaf (Revisely Dev): an R at the page’s foot asks about the page (every question answered live and counted, none ready beforehand), a held ayah’s menu asks about the ayah, both answered from the tafsir; Settings’ switch takes both away', async () => {
  setZone(ZONES.amman);
  setNow('2026-11-26 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true });
  revoMomentSeen(phone, uid);
  const asks = watchFunction('revoAsk');
  try {
    app = await phone.open(readerRevoStack);
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await app.act(() => app.mods.require<Nav>('./navRef').navigation.current.navigate('QuranReader', { pageNumber: 379 }));
    await app.until(() => app.screen.queryByTestId('reader-revo') != null, 'Revo at the page’s foot');
    // In the room under the page (the quiet footer), never on the page.
    const { within } = app.mods.rtl;
    expect(within(app.screen.getByTestId('reader-quiet-footer')).getByTestId('reader-revo')).toBeTruthy();

    // About the page: its chip, the line, the starters; the question carries the page's ayat (no step to find them).
    await tap(app, 'reader-revo');
    await app.until(() => app.screen.queryByText(/Ask me anything about this page/) != null, 'Revo about the page');
    expect(app.screen.getByText('An-Naml, 3rd page')).toBeTruthy();
    // The line names the books chosen (REVO-47): Ibn Kathir, everyone's to start.
    expect(app.screen.getByText(/I answer only from Ibn Kathir, and show you where/)).toBeTruthy();
    await tap(app, 'revo-chip-What’s happening here?');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');
    expect(asks.sent[asks.sent.length - 1]).toMatchObject({ question: 'What’s happening here?', quran: { from: [27, 23], to: [27, 35] } });
    // Answered live, and counted, though an answer from Ibn Kathir alone is written ahead for this page
    // (functions/test-recordings/tafsir/answers/ibnKathir/p379.json): none of those is served (Majd, Nov 30 2026).
    expect(await modelRequests(uid)).toMatchObject([{ kind: 'revo-tafsir', stream: true }]);
    expect((await getServerDoc(`revoUsage/${uid}`))?.count).toBe(1);
    expect(app.screen.getByTestId('revo-tafsir-source-ibnKathir')).toBeTruthy();
    expect(app.screen.queryByTestId('revo-tafsir-source-saadi')).toBeNull();
    // So is another question on the page.
    await ask(app, 'Why did she send a gift instead of answering?');
    await app.until(() => app.screen.queryAllByTestId('revo-tafsir-sources').length === 2, 'the live answer');
    expect((await modelRequests(uid)).map((r) => r.kind)).toEqual(['revo-tafsir', 'revo-tafsir']);
    await closeRevo(app);

    // A held ayah: "Ask Revo" first in its menu, about that ayah.
    const { holdAyah } = require('../harness/pager') as { holdAyah: (s: number, a: number) => void };
    await app.act(async () => holdAyah(27, 35));
    await tap(app, 'verse-menu-askRevo');
    await app.until(() => app.screen.queryByText(/Ask me anything about this ayah/) != null, 'Revo about the ayah');
    expect(app.screen.getByText('An-Naml 35')).toBeTruthy();
    await closeRevo(app);

    // Settings → Revo AI → In the mushaf, off: neither shows.
    await setServerDoc(`coachSettings/${uid}`, { revoOn: true, mushafOn: false });
    await app.until(() => app.screen.queryByTestId('reader-revo') == null, 'Revo gone from the page’s foot');
    await app.act(async () => holdAyah(27, 35));
    await app.until(() => app.screen.queryByTestId('verse-menu-play') != null, 'the verse menu');
    expect(app.screen.queryByTestId('verse-menu-askRevo')).toBeNull();
  } finally {
    asks.restore();
    await app.close();
  }
});

it('[REVO-45] [REVO-47] with all four books chosen, the page’s first starter is answered live too: no answer written ahead is ever shown', async () => {
  setZone(ZONES.amman);
  setNow('2026-11-26 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  // All four: the answer written ahead from all four quotes only chosen books, so it was served until Nov 30 2026.
  const ready = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'functions', 'test-recordings', 'tafsir', 'answers', 'p379.json'), 'utf8')) as { text: string; sources: unknown[] };
  expect(ready.sources.length).toBeGreaterThan(0);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true, tafsirBooks: ['tabari', 'ibnKathir', 'qurtubi', 'saadi'] });
  revoMomentSeen(phone, uid);
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
    replies: {
      'revo-tafsir': {
        content: [
          { type: 'text', text: 'The hoopoe finds a people who bow to the sun.\n\n' },
          { type: 'text', text: 'Al-Sa’di says so.', citations: [{ type: 'char_location', cited_text: '', document_index: 0, document_title: "Tafsir al-Sa'di", start_char_index: 0, end_char_index: 48 }] },
        ],
      },
    },
  });
  try {
    app = await phone.open(readerRevoStack);
    await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
    await app.act(() => app.mods.require<Nav>('./navRef').navigation.current.navigate('QuranReader', { pageNumber: 379 }));
    await app.until(() => app.screen.queryByTestId('reader-revo') != null, 'Revo at the page’s foot');
    await tap(app, 'reader-revo');
    await app.until(() => app.screen.queryByText(/Ask me anything about this page/) != null, 'Revo about the page');
    await tap(app, 'revo-chip-What’s happening here?');
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');
    expect(app.screen.getByText(/The hoopoe finds a people who bow to the sun/)).toBeTruthy();
    expect(app.screen.queryByText(ready.text)).toBeNull();
    expect((await modelRequests(uid)).map((r) => r.kind)).toEqual(['revo-tafsir']);
    expect((await getServerDoc(`revoUsage/${uid}`))?.count).toBe(1);
  } finally {
    await app.close();
  }
});

it('[REVO-46] [REVO-35] Revo’s greeting from Home (Revisely Dev), while today isn’t done, offers the tafsir of the next page, and its starter asks about that page', async () => {
  setZone(ZONES.amman);
  setNow('2026-11-26 10:00');
  const phone = new Phone('phone');
  let app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true });
  revoMomentSeen(phone, uid);
  const asks = watchFunction('revoAsk');
  try {
    app = await phone.open(revoStack);
    await new Home(app).ready();
    await tap(app, 'revo-button');
    // Today starts at Al-Fatihah (pages 1–5 today): the greeting ends with the offer, and the first starter takes it.
    await app.until(() => app.screen.queryByText(/Want what the tafsir says about Al-Fatihah before you go on\?/) != null, 'the offer');
    await tap(app, 'revo-chip-What does the tafsir say?');
    await app.until(() => asks.calls === 1, 'the question');
    expect(asks.sent[0]).toMatchObject({ question: 'What does the tafsir say?', quran: { from: [1, 1], to: [1, 7] } });
  } finally {
    asks.restore();
    await app.close();
  }
});
