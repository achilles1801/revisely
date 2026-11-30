// A conversation with Revo about the Qur'an, asked from Home (REVO-44, Revisely Dev): what follows in it stays on its ayat,
// from the books, though the words alone don't say so ("And what happened next?", "See al-Sa'di's view"); another passage
// is answered from that passage; anything else goes to Revo as always. Until Nov 30 2026 the functions read a conversation
// back without its ayat, so a follow-up was answered by Revo in its own words, with no book and no quote. The real app,
// functions and Firestore; only the model is a stand-in, and where a question is, is said of the questions it names only.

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

function stack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const { RevoHost } = req<any>('src/components/revo/RevoHost');
  const { navigationRef } = req<any>('src/navigation/navigationRef');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  const ref = (r: unknown) => {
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
        ...['ActiveRevision', 'Settings', 'PlanEdit', 'PlanDayEdit', 'Activity', 'ActivityAll', 'ActivityDay', 'Memorization', 'Insights', 'QuranReader'].map((name) =>
          h(Stack.Screen, { key: name, name, component: Elsewhere }),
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

type Logged = { kind: string; problems: string[]; messages: { role: string; content: unknown }[]; at: number };
async function modelRequests(uid: string): Promise<Logged[]> {
  const docs = (await listServerDocs(`emulator/anthropic/accounts/${uid}/requests`)) as unknown as Logged[];
  return docs.sort((a, b) => Number(a.at) - Number(b.at));
}
const documentsOf = (r: Logged) => (r.messages[0].content as { type: string; title?: string; context?: string }[]).filter((b) => b.type === 'document');
const counted = async (uid: string) => Number((await getServerDoc(`revoUsage/${uid}`))?.count ?? 0);

/** A cited answer, as the API sends one: the words, then a sentence quoting the first of a document. */
const cited = (answer: string, said: string, title: string, doc = 0): Parameters<typeof setServerDoc>[1][string] => ({
  content: [
    { type: 'text', text: `${answer}\n\n` },
    { type: 'text', text: said, citations: [{ type: 'char_location', cited_text: '', document_index: doc, document_title: title, start_char_index: 0, end_char_index: 48 }] },
  ],
});
const KATHIR = 'Tafsir Ibn Kathir';
const SAADI = "Tafsir al-Sa'di";
const GIFT = 'Why did she send a gift instead of answering?';
const NEXT = 'And what happened next?';
const AT_THE_GIFT = [{ question: GIFT, text: '{"about_quran":true,"ayat":[{"surah":27,"from":23,"to":35}]}' }];
const SAME = '{"about_quran":true,"ayat":[]}';

async function account(phone: Phone, books?: string[]): Promise<string> {
  setZone(ZONES.amman);
  setNow('2026-11-30 10:00');
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  await setServerDoc(`coachSettings/${uid}`, { revoOn: true, ...(books ? { tafsirBooks: books } : {}) });
  revoMomentSeen(phone, uid);
  return uid;
}

async function openRevo(phone: Phone): Promise<OpenApp> {
  const app = await phone.open(stack);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  await new Home(app).ready();
  await tap(app, 'revo-button');
  await app.until(() => app.screen.queryByTestId('revo-input') != null, 'the chat');
  return app;
}

const reply = (asks: { results: Record<string, unknown>[] }, i: number) =>
  (asks.results[i] as { result: { chatId: string; reply: { text: string; sources?: { book: string; said: string }[] }; remainingToday: number } }).result;

it('[REVO-44] [REVO-49] “And what happened next?” from Home is answered from the same ayat, by the books, and checked for rulings like any answer from them; so is one after a question about something else', async () => {
  const phone = new Phone('phone');
  const uid = await account(phone);
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
    replies: {
      'revo-locate': AT_THE_GIFT,
      'revo-locate-next': [{ question: NEXT, text: SAME }],
      'revo-tafsir': cited('She wanted to test him.', 'Ibn Kathir says she sent it to test him.', KATHIR),
    },
  });
  const asks = watchFunction('revoAsk');
  const app = await openRevo(phone);
  try {
    await ask(app, GIFT);
    await app.until(() => app.screen.queryAllByTestId('revo-tafsir-sources').length === 1, 'the answer from the tafsir');

    // The next question names nothing; its answer from the books states a ruling in the middle.
    await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
      replies: {
        'revo-locate-next': [{ question: NEXT, text: SAME }],
        'revo-tafsir': cited('He sent the gift back.\n\nMore on it. It is obligatory on a ruler to refuse one.\n\nIbn Kathir tells next of the throne.', 'Ibn Kathir says he sent it back.', KATHIR),
      },
    });
    await ask(app, NEXT);
    await app.until(() => app.screen.queryAllByTestId('revo-tafsir-sources').length === 2, 'the next answer from the tafsir');
    expect(app.screen.getByText(/Ibn Kathir tells next of the throne\./)).toBeTruthy();
    expect(app.screen.getByText(/a qualified teacher is the one to ask/)).toBeTruthy();
    expect(app.screen.queryByText(/obligatory/)).toBeNull();

    // The same ayat's words were sent again, with the conversation; ordinary Revo was never asked.
    let requests = await modelRequests(uid);
    expect(requests.map((r) => r.kind)).toEqual(['revo-locate', 'revo-tafsir', 'revo-locate-next', 'revo-tafsir']);
    expect(requests.every((r) => r.problems.length === 0)).toBe(true);
    expect(documentsOf(requests[3]).map((d) => [d.title, d.context])).toEqual(documentsOf(requests[1]).map((d) => [d.title, d.context]));
    expect(JSON.stringify(requests[2].messages)).toContain('surah 27, ayat 23 to 35');
    expect(JSON.stringify(requests[2].messages)).toContain(GIFT);
    expect(await counted(uid)).toBe(2);

    // A question about their own revision goes to Revo, in the same conversation; what follows on the ayat is still from them.
    await ask(app, 'How was my week?');
    await app.until(() => asks.results.length === 3, 'Revo’s own answer');
    expect(reply(asks, 2).reply.sources).toBeUndefined();
    await ask(app, NEXT);
    await app.until(() => asks.results.length === 4, 'the answer from the tafsir again');
    expect(reply(asks, 3).reply.sources?.map((s) => s.book)).toEqual(['ibnKathir']);
    requests = await modelRequests(uid);
    expect(requests.slice(4).map((r) => r.kind)).toEqual(['revo-locate-next', 'revo-ask', 'revo-locate-next', 'revo-tafsir']);
    expect(new Set(asks.results.map((_, i) => reply(asks, i).chatId)).size).toBe(1);
    expect(await counted(uid)).toBe(4);
  } finally {
    asks.restore();
    await app.close();
  }
});

it('[REVO-44] “How was my week?” next in a conversation about the Qur’an is answered by Revo, not from the books', async () => {
  const phone = new Phone('phone');
  const uid = await account(phone);
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, { replies: { 'revo-locate': AT_THE_GIFT, 'revo-tafsir': cited('She wanted to test him.', 'Ibn Kathir says so.', KATHIR) } });
  const asks = watchFunction('revoAsk');
  const app = await openRevo(phone);
  try {
    await ask(app, GIFT);
    await app.until(() => app.screen.queryByTestId('revo-tafsir-sources') != null, 'the answer from the tafsir');
    // The stand-in's own reply for it is a real one: not about the Qur'an (revo-locate-next.json).
    await ask(app, 'How was my week?');
    await app.until(() => asks.results.length === 2, 'Revo’s own answer');
    expect(reply(asks, 1).reply.sources).toBeUndefined();
    expect(app.screen.getAllByTestId('revo-tafsir-sources')).toHaveLength(1);
    expect((await modelRequests(uid)).map((r) => r.kind)).toEqual(['revo-locate', 'revo-tafsir', 'revo-locate-next', 'revo-ask']);
  } finally {
    asks.restore();
    await app.close();
  }
});

it('[REVO-47] “See al-Sa’di’s view” from Home shows the answer already written, at once and not counted: nothing is asked of the model, the step that finds the ayat neither', async () => {
  const phone = new Phone('phone');
  const uid = await account(phone);
  const nothing = { text: 'It doesn’t say why.' };
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
    replies: {
      'revo-locate': AT_THE_GIFT,
      'revo-tafsir:ibnKathir': nothing,
      'revo-tafsir:saadi': cited('She wanted to see whether he was a king or a prophet.', 'Al-Sa’di says it was a test.', SAADI),
      'revo-tafsir:tabari': nothing,
      'revo-tafsir:qurtubi': nothing,
    },
  });
  const asks = watchFunction('revoAsk');
  const app = await openRevo(phone);
  try {
    await ask(app, GIFT);
    await app.until(() => app.screen.queryByTestId('revo-tafsir-offer') != null, 'the offer of another book’s view');
    const before = (await modelRequests(uid)).map((r) => r.kind);
    expect(before).toEqual(['revo-locate', 'revo-tafsir', 'revo-tafsir', 'revo-tafsir', 'revo-tafsir']);
    await tap(app, 'revo-chip-See al-Sa’di’s view');
    await app.until(() => app.screen.queryByText(/whether he was a king or a prophet/) != null, 'al-Sa’di’s answer');
    expect(app.screen.getByTestId('revo-tafsir-source-saadi')).toBeTruthy();
    expect(asks.sent[1]).toMatchObject({ question: 'What does al-Sa’di say?', tafsirBook: 'saadi' });
    expect(asks.sent[1]).not.toHaveProperty('quran');
    expect((await modelRequests(uid)).map((r) => r.kind)).toEqual(before);
    expect(await counted(uid)).toBe(1);
  } finally {
    asks.restore();
    await app.close();
  }
});

it('[REVO-44] another passage asked about next is answered from that passage, and what follows goes on from there', async () => {
  const phone = new Phone('phone');
  const uid = await account(phone, ['saadi']);
  const OTHER = 'And what does al-Ma’idah 32 say about killing?';
  // Al-Ma'idah 32–36 is page 113, al-Sa'di's passages of it (functions/test-recordings/tafsir/p113.json).
  expect(JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'functions', 'test-recordings', 'tafsir', 'p113.json'), 'utf8')).page).toBe(113);
  await setServerDoc(`emulator/anthropic/accounts/${uid}`, {
    replies: {
      'revo-locate': AT_THE_GIFT,
      'revo-locate-next': [
        { question: OTHER, text: '{"about_quran":true,"ayat":[{"surah":5,"from":32,"to":36}]}' },
        { question: NEXT, text: SAME },
      ],
      'revo-tafsir': cited('The book speaks of it.', 'Al-Sa’di says so.', SAADI),
    },
  });
  const asks = watchFunction('revoAsk');
  const app = await openRevo(phone);
  try {
    await ask(app, GIFT);
    await app.until(() => asks.results.length === 1, 'the first answer');
    await ask(app, OTHER);
    await app.until(() => asks.results.length === 2, 'the answer on the other passage');
    await ask(app, NEXT);
    await app.until(() => asks.results.length === 3, 'the answer after it');
    const requests = await modelRequests(uid);
    expect(requests.map((r) => r.kind)).toEqual(['revo-locate', 'revo-tafsir', 'revo-locate-next', 'revo-tafsir', 'revo-locate-next', 'revo-tafsir']);
    expect([1, 3, 5].map((i) => documentsOf(requests[i])[0].context)).toEqual(['On surah 27, ayat 23 to 35', 'On surah 5, ayat 32 to 36', 'On surah 5, ayat 32 to 36']);
    // The step reads the last question with where the conversation is now.
    expect(JSON.stringify(requests[4].messages)).toContain('surah 5, ayat 32 to 36');
  } finally {
    asks.restore();
    await app.close();
  }
});
