// Online, signing in never flashes the offline screen (BEHAVIOUR.md SYNC-7; Majd, Nov 28 2026: "everyone i login for a
// split second i get the no wifi / disconnected "error" screen -- this shouldn't be appearing at all"). Every sign-in
// reads the user document once (AuthContext's getUser), so Firestore has it in memory and the account's listener first
// hears that copy, marked "from the cache", before the server answers. That was taken for "the server can't be reached",
// and with no copy of the account on the phone yet (a new phone, or after signing out) the app showed "Connect to the
// internet to set up" until the server's answer came. Each render is watched (OpenApp.seen), so a one-frame flash counts.

import { newAccount, pagesRange } from '../harness/account';
import { setNow, setZone, ZONES } from '../harness/clock';
import { failInternetChecks } from '../harness/netinfo';
import { Phone } from '../harness/phone';
import { Home, homeStack } from '../harness/screens';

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
