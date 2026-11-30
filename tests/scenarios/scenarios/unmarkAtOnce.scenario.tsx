// A page marked memorized and unmarked at once, just after a cold start (BEHAVIOUR.md SYNC-8). In CI (runs 46314834468 and
// 46320767382, Nov 29 2026) a page unmarked a moment after it was marked stayed memorized, on screen and on the server: the
// unmark was lost. A write acknowledged before the pages listener's first answer leaves Firestore nothing to show for that
// page, and the answer comes without it (603 pages, then 604); a change made from that list left the page out.
//
// The first test hands the app that answer (Firestore's timing decides whether it gives it; measured with the SDK and the
// emulator alone, Nov 29 2026: "server, 603 documents", then 604). The others stay on the fast path, where it was seen: nothing in them waits for
// a change to reach the server before the next, beyond what the sighting did, and a failure prints what the screen showed,
// what the server holds and every send. If one fails, don't rerun it away: TESTING.md, "When develop is red".
//
// To run them many times: UNMARK_TIMES=100 (cold starts of each case; CI does a few of each).

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { getServerDoc } from '../harness/serverDocs';
import { Home } from '../harness/screens';
import { Phone, type Booted, type OpenApp, revoMomentSeen } from '../harness/phone';

const DAY = '2026-11-19';
const PAGE = 582;
const TIMES = Number(process.env.UNMARK_TIMES ?? 5);

type PagesAnswer = Parameters<Parameters<typeof import('../../../src/services/firestoreService').subscribeToPages>[0]>;

/** What the server answers for the pages, when the test hands it to the app itself. */
let answers: { held: PagesAnswer | null; give: ((...a: PagesAnswer) => void) | null } | null = null;

function home(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  // Made before the app is drawn, so before it subscribes.
  const svc = req<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
  const mine = answers;
  if (mine) {
    const subscribe = svc.subscribeToPages;
    jest.spyOn(svc, 'subscribeToPages').mockImplementation((callback, ...rest) => {
      mine.give = callback;
      return subscribe((...answer) => {
        if (!answer[1].fromCache) mine.held = answer;
      }, ...rest);
    });
  }
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  return h(
    ReadingTimerProvider,
    null,
    h(
      NavigationContainer,
      null,
      h(Stack.Navigator, { screenOptions: { headerShown: false, animation: 'none' } }, h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default })),
    ),
  );
}

const shown = (app: OpenApp) => app.app.pages.find((p) => p.pageNumber === PAGE)?.status;
const held = async (app: OpenApp) => (await getServerDoc(`users/${app.uid}/pages/${PAGE}`))?.status;

/** What happened, for a failure's message: the sends (as the outbox crosses them off), and each change on screen. */
function record(app: OpenApp) {
  const t0 = performance.now();
  const lines: string[] = [];
  const note = (what: string) => lines.push(`${Math.round(performance.now() - t0)} ms ${what}`);
  const { onApplied } = app.mods.require<typeof import('../../../src/lib/offline/sync')>('src/lib/offline/sync');
  const off = onApplied((_uid, { op }) => {
    note(`sent ${op.kind === 'pages' ? `pages ${JSON.stringify(op.pages)}` : op.kind === 'user' ? `user ${JSON.stringify(op.fields)}` : op.kind}`);
  });
  let last = '';
  const look = () => {
    const now = `${shown(app)}, ${app.app.pages.length} pages, ${app.app.pendingChanges} to send`;
    if (now !== last) note(`shows ${now}`);
    last = now;
  };
  return { lines, note, look, off };
}

/** Saves the page memorized or not, from the pages shown, as every screen that marks one does. */
async function save(app: OpenApp, memorized: boolean): Promise<void> {
  const status = memorized ? ('memorized' as const) : ('not_memorized' as const);
  const next = app.app.pages.map((p) => (p.pageNumber === PAGE ? { ...p, status, dateMemorized: memorized ? `${DAY}T09:00:00.000Z` : null } : p));
  await app.act(() => app.app.updatePages(next, [PAGE]));
}

/** An account with Juz 30 memorized but its first page, its phone closed. */
async function account(): Promise<Phone> {
  setZone(ZONES.london);
  setNow(`${DAY} 08:00`);
  const phone = new Phone();
  const app = await newAccount(phone, { memorized: pagesRange(583, 604), user: { dailyPageCapacity: 10 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  revoMomentSeen(phone, uid);
  return phone;
}

async function coldStart(phone: Phone): Promise<OpenApp> {
  setNow(`${DAY} 10:00`);
  const app = await phone.open(home);
  await new Home(app).ready();
  return app;
}

/** Waits for what the screen shows and the server holds, once nothing is left to send, and half a second on. */
async function expectUnmarked(app: OpenApp, { lines, look, off }: ReturnType<typeof record>): Promise<void> {
  const deadline = performance.now() + 20_000;
  while ((shown(app) !== 'not_memorized' || app.app.pendingChanges > 0 || (await held(app)) !== 'not_memorized') && performance.now() < deadline) {
    await app.idle(25);
    look();
  }
  for (let i = 0; i < 10; i++) {
    await app.idle(50);
    look();
  }
  off();
  const end = { screen: shown(app), server: await held(app), toSend: app.app.pendingChanges };
  if (end.screen !== 'not_memorized' || end.server !== 'not_memorized' || end.toSend !== 0) {
    throw new Error(
      `SYNC-8: the page was unmarked last, and the screen shows ${end.screen}, the server holds ${end.server}, ${end.toSend} to send.\n` +
        `Don't rerun it away: TESTING.md, "When develop is red".\n${lines.join('\n')}\n${app.describe()}`,
    );
  }
}

describe('[SYNC-8] a page marked and unmarked just after a cold start is unmarked, on screen and on the server', () => {
  it('when the first answer comes without the page just marked', async () => {
    const phone = await account();
    const hand: NonNullable<typeof answers> = { held: null, give: null };
    answers = hand;
    const app = await coldStart(phone);
    answers = null;
    const rec = record(app);
    rec.look();
    // From the copy on the phone, no answer yet: the mark goes out and is acknowledged.
    await save(app, true);
    await app.untilSynced();
    await app.until(() => hand.held?.[0].find((p) => p.pageNumber === PAGE)?.status === 'memorized', 'the server to have it');
    rec.note('marked, and acknowledged');
    // The first answer, without it.
    await app.act(async () => hand.give!(hand.held![0].filter((p) => p.pageNumber !== PAGE), hand.held![1]));
    rec.look();
    expect([app.app.pages.length, shown(app)]).toEqual([604, 'memorized']);
    await save(app, false);
    rec.note('unmarked');
    rec.look();
    expect(shown(app)).toBe('not_memorized');
    await app.untilSynced();
    // The answer that has the page, read between the two; then the next.
    await app.until(() => hand.held![0].find((p) => p.pageNumber === PAGE)?.status === 'not_memorized', 'the server to have that');
    await app.act(async () => hand.give!(hand.held![0], hand.held![1]));
    await expectUnmarked(app, rec);
    await app.close();
  }, 90_000);

  it('at once', async () => {
    const phone = await account();
    for (let i = 0; i < TIMES; i++) {
      const app = await coldStart(phone);
      const rec = record(app);
      rec.look();
      await save(app, true);
      rec.note('marked');
      rec.look();
      await save(app, false);
      rec.note('unmarked');
      rec.look();
      await expectUnmarked(app, rec);
      await app.close();
    }
  }, 60_000 + TIMES * 25_000);

  it('once the mark shows and has landed, as it was seen', async () => {
    const phone = await account();
    for (let i = 0; i < TIMES; i++) {
      const app = await coldStart(phone);
      const rec = record(app);
      rec.look();
      await save(app, true);
      rec.note('marked');
      for (let n = 0; n < 200 && (await held(app)) !== 'memorized'; n++) {
        await app.idle(10);
        rec.look();
      }
      await save(app, false);
      rec.note('unmarked');
      rec.look();
      await expectUnmarked(app, rec);
      await app.close();
    }
  }, 60_000 + TIMES * 25_000);
});
