// Online, signing in never flashes the offline screen (BEHAVIOUR.md SYNC-7; Majd, Nov 28 2026: "everyone i login for a
// split second i get the no wifi / disconnected "error" screen -- this shouldn't be appearing at all"). Every sign-in
// reads the user document once (AuthContext's getUser), so Firestore has it in memory and the account's listener first
// hears that copy, marked "from the cache", before the server answers. That was taken for "the server can't be reached",
// and with no copy of the account on the phone yet (a new phone, or after signing out) the app showed "Connect to the
// internet to set up" until the server's answer came. Each render is watched (OpenApp.seen), so a one-frame flash counts.

import { newAccount, pagesRange } from '../harness/account';
import { withAuthRetry } from '../harness/authRetry';
import { setNow, setZone, ZONES } from '../harness/clock';
import { failInternetChecks } from '../harness/netinfo';
import { PASSWORD, Phone } from '../harness/phone';
import { Home, homeStack } from '../harness/screens';
import { getServerDoc, listServerDocs } from '../harness/serverDocs';

it('[SYNC-7] online: signing in on a new phone, signing out and in again, and a cold start never show "Connect to the internet to set up" or "Offline"', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-28 09:00');
  const a = new Phone('phone A');
  const first = await newAccount(a, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  await first.close();

  // Another phone, nothing of the account on it: sign in.
  const b = new Phone('phone B');
  const app = await b.open();
  await app.signIn(a.email!);
  expect(app.app.user).toBeTruthy();
  expect(app.seen).toEqual({ connectionNeeded: false, offline: false });

  // Sign out (the copy on the phone goes) and in again in the same run: Firestore still remembers the account.
  await app.act(() => (app.auth.signOutUser as () => Promise<void>)());
  await app.until(() => !app.auth.firebaseUser && !app.app.user, 'signed out');
  await app.signIn(a.email!);
  expect(app.app.pages.filter((p) => p.status === 'memorized')).toHaveLength(23);
  expect(app.seen).toEqual({ connectionNeeded: false, offline: false });
  await app.close();

  // A cold start, still signed in, from the copy on the phone.
  const again = await b.open();
  await again.untilLoaded();
  await again.idle(500);
  expect(again.seen).toEqual({ connectionNeeded: false, offline: false });
  await again.close();
});

// A nightly E2E run (Dec 31 2026) caught Home saying "Offline" for a few seconds with the server answering all along: one
// of the internet checks NetInfo sends every minute on iOS had gone unanswered. A dropped request is not being offline.
it('[SYNC-7] online: an internet check that fails, then passes, never puts "Offline" on Home; no answer for 6 s does, until there is one', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-31 10:30');
  const phone = new Phone('one failed check');
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  await first.close();
  const app = await phone.open(homeStack);
  await app.untilLoaded();
  await new Home(app).ready();
  const note = () => app.screen.queryByTestId('offline-note') != null;

  // One is dropped, then two in a row: asked again at once, and the server is there.
  for (const times of [1, 2]) {
    await app.act(() => failInternetChecks(times));
    await app.idle(1_000);
    if (times === 2) await app.act(() => failInternetChecks(0));
    expect(note()).toBe(false);
  }
  await app.idle(6_500);
  expect(app.seen).toEqual({ connectionNeeded: false, offline: false });

  // Wi-Fi without internet: no check passes. "Offline" after 6 s, and gone with the first that does.
  await app.act(() => failInternetChecks(Infinity));
  await app.idle(3_000);
  expect(note()).toBe(false);
  await app.until(note, 'Home to say "Offline"', 10_000);
  expect(app.app.connectionNeeded).toBe(false);
  await app.act(() => failInternetChecks(0));
  await app.until(() => !note(), '"Offline" to go', 5_000);
  await app.close();
});

// Wi-Fi without internet for longer: NetInfo goes on asking (null, then its answer), and nothing it says in between may
// take "Offline" away and bring it back. (NetInfo's own timing over two minutes: src/lib/offline/__tests__/connectivity.)
it('[SYNC-7] a long outage with Wi-Fi on: "Offline" comes after the wait, stays through every failed check, and goes with the first that passes', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-31 10:30');
  const phone = new Phone('no internet for long');
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  await first.close();
  const app = await phone.open(homeStack);
  await app.untilLoaded();
  await new Home(app).ready();
  const note = () => app.screen.queryByTestId('offline-note') != null;

  await app.firestoreNetwork(false);
  await app.act(() => failInternetChecks(Infinity));
  await app.idle(3_000);
  expect(note()).toBe(false);
  await app.until(note, 'Home to say "Offline"', 10_000);

  // Eight more checks, each sent and failed, over about 8 s: longer than the wait, so a second one would show.
  const NetInfo = app.mods.require<{ default: { refresh: () => Promise<unknown> } }>('@react-native-community/netinfo').default;
  for (let i = 0; i < 8; i++) {
    await app.act(() => NetInfo.refresh());
    expect(note()).toBe(true);
    await app.idle(900);
    expect(note()).toBe(true);
  }
  expect(app.offlineChanges).toEqual([true]);

  // The internet is back.
  await app.firestoreNetwork(true);
  await app.act(() => failInternetChecks(0));
  await app.until(() => !note(), '"Offline" to go', 10_000);
  await app.idle(1_000);
  expect(app.offlineChanges).toEqual([true, false]);
  await app.close();
});

it('[SYNC-7] [SYNC-1] no internet, and "Offline" not said yet: a page revised in those seconds is kept when the app is quit at once, and reaches the server once', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-31 10:30');
  const phone = new Phone('revised in the wait');
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  await first.close();
  let app = await phone.open(homeStack);
  await app.untilLoaded();
  let home = new Home(app);
  await home.ready();
  const session = await home.startSession();
  const page = session.current()!;
  // The day's session, and the pages of its items in Activity.
  const onServer = async (uid: string) => ({
    day: (await getServerDoc(`users/${uid}/sessions/2026-12-31`))?.pagesRevised ?? null,
    items: (await listServerDocs(`users/${uid}/revisions`)).map((d) => d.pages),
  });

  // Wi-Fi stays on, the internet goes; the page is revised, and the app put away and quit with "Offline" never said.
  await app.firestoreNetwork(false);
  await app.act(() => failInternetChecks(Infinity));
  await session.check();
  await app.background();
  await app.until(() => app.app.pendingChanges > 0, 'the page to be kept on the phone', 3_000);
  expect(app.seen.offline).toBe(false);
  const { uid } = app;
  await app.close({ settleMs: 0 });
  expect(await onServer(uid)).toEqual({ day: null, items: [] });

  // Opened again with internet: there, and on the server once.
  app = await phone.open(homeStack);
  await app.untilLoaded();
  home = new Home(app);
  await home.ready();
  await app.untilSynced();
  expect(app.app.logs.map((l) => [l.date, l.pagesRevised])).toEqual([['2026-12-31', [page]]]);
  await app.close();
  expect(await onServer(uid)).toEqual({ day: [page], items: [[page]] });
  expect((await getServerDoc(`users/${uid}/pages/${page}`))?.totalRevisionCount).toBe(1);
});

it('[SYNC-7] the first sign-in on a new phone, with an internet check that fails and then passes: never "Connect to the internet to set up"', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-31 10:30');
  const a = new Phone('phone A');
  const first = await newAccount(a, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  await first.close();

  // One fails as Sign in is tapped, and one as it goes through, with nothing of the account here yet.
  const b = new Phone('phone B');
  const app = await b.open();
  await app.act(async () => {
    failInternetChecks(1);
    await withAuthRetry(() => app.auth.signIn(a.email!, PASSWORD));
    expect(app.app.user).toBeFalsy();
    failInternetChecks(1);
  });
  await app.untilLoaded();
  expect(app.app.pages.filter((p) => p.status === 'memorized')).toHaveLength(23);
  expect(app.seen).toEqual({ connectionNeeded: false, offline: false });
  await app.idle(6_500);
  expect(app.seen).toEqual({ connectionNeeded: false, offline: false });
  await app.close();
});
