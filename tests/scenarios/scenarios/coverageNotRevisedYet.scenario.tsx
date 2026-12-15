// Coverage on a new account (ACT-25), as 1.0.5 ships it: the shelf (ACT-60). Majd, Nov 8 2026: a new account with only
// Juz 30 memorized and five of its pages revised showed Juz 30 in red ("30+ days") on Coverage, a day after it began: a
// page never revised counted as over 30 days. Now a page never revised counts from when it was memorized (or the
// account's first day): "not yet", neutral, for 30 days, and only then never revised.

import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { setNow, setZone, ZONES } from '../harness/clock';
import { Home, activityStack, flatText, homeStack } from '../harness/screens';
import { Phone, type OpenApp } from '../harness/phone';

async function tap(app: OpenApp, testID: string): Promise<void> {
  const { fireEvent } = app.mods.rtl;
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  const el = app.screen.getByTestId(testID);
  await app.act(async () => {
    fireEvent.press(el);
  });
  await app.idle(50);
}

/** Activity → Coverage's row → the shelf: what Juz 30's book says on its spine, and what VoiceOver reads for it. */
async function openShelf(app: OpenApp): Promise<{ spine: () => string; book: () => string }> {
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  await app.act(async () => {
    nav.current.navigate('Activity');
  });
  await app.until(() => app.screen.queryByTestId('activity-blocks-views') != null, 'Activity');
  await tap(app, 'insights-row-coverage');
  await app.until(() => app.screen.queryByTestId('shelf-book-30', { includeHiddenElements: true }) != null, 'the shelf');
  return {
    spine: () => flatText(app.screen.getByTestId('shelf-days-30', { includeHiddenElements: true })),
    book: () => (app.screen.getByTestId('shelf-book-30').props.accessibilityLabel as string).replace(/\u00a0/g, ' '),
  };
}

it('[ACT-25] [ACT-60] A new account’s juz, five pages revised and the rest never: “not yet”, not late; thirty days on, never revised', async () => {
  setZone(ZONES.chicago);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(582, 604), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.close();
  await markPreviewTester(uid);

  // The next morning, the day's five pages revised.
  setNow('2026-11-03 09:00');
  const h = await phone.open(homeStack);
  const home = new Home(h);
  await home.ready();
  const session = await home.startSession();
  await session.swipeThrough(5);
  await session.back();
  await h.untilSynced();
  await h.close();

  // A juz is as recent as its least recently revised page: the eighteen never revised, memorized yesterday.
  const app = await phone.open(activityStack);
  const shelf = await openShelf(app);
  await app.until(() => shelf.spine() === 'not yet', `Juz 30’s spine to say "not yet" (it says "${shelf.spine()}")`);
  // Neutral: not late, not never, no days counted against it.
  expect(shelf.book()).toBe('Juz 30, not all revised yet');
  expect(shelf.book()).not.toMatch(/late|never|days ago/);
  await app.close();

  // A month on, with nothing revised since: those pages have gone 30 days on record, never revised, and late.
  setNow('2026-12-04 09:00');
  const later = await phone.open(activityStack);
  const shelfLater = await openShelf(later);
  await later.until(() => shelfLater.spine() === 'never', `Juz 30’s spine to say "never" (it says "${shelfLater.spine()}")`);
  expect(shelfLater.book()).toBe('Juz 30, not all ever revised, late');
  await later.close();
});
