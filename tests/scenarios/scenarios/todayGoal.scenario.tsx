// HOME-12's offer inside Today (HOME-15): "Set a memorizing goal" opens the goal's sheet at once, and × says where a goal is set, as
// they do under the ring. Found by the store scenarios (Dec 2026): the goal's sheet is Home's, so it waited for Today's modal turn
// (SHEET-1) and a tap on the words did nothing until Today was closed by hand. Today now runs both once it has gone, as its other rows do.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { getServerDoc } from '../harness/serverDocs';
import { Home, flatText, homeStack } from '../harness/screens';
import { plain } from '../harness/words';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';
import { refusedModals } from '../harness/modal';

jest.mock('../../../src/lib/release/memorizing', () => ({ ...jest.requireActual('../../../src/lib/release/memorizing'), memorizingEnabled: () => true }));
jest.mock('../../../src/lib/release/homeV3', () => ({ ...jest.requireActual('../../../src/lib/release/homeV3'), homeV3Enabled: () => true, useHomeV3: () => true }));
jest.mock('../../../src/lib/release/homeRing', () => ({ ...jest.requireActual('../../../src/lib/release/homeRing'), homeRingEnabled: () => true }));

const MONDAY = '2026-11-02';
const HIDDEN = { includeHiddenElements: true } as const;
const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID, HIDDEN) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID, HIDDEN);
  return el ? plain(flatText(el)) : null;
};
async function press(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => has(app, testID), testID);
  await app.act(async () => void app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID)));
  await app.idle(50);
}

/** Home as Revisely Dev and 1.0.5 have it: the ring is the button that opens Today (HOME-15). */
const ringHome = (mods: Booted) => {
  mods.require<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  mods.require<typeof import('../../../src/lib/release/ringOpens')>('src/lib/release/ringOpens').setRingOpensForTests(true);
  return homeStack(mods);
};

/** A tester with pages 1-20 memorized and no memorizing goal ever, on Home with Today open. */
async function todayOpen(): Promise<{ app: OpenApp; uid: string }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const first = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  const uid = first.uid;
  await first.untilSynced();
  await first.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(ringHome);
  await new Home(app).ready();
  await press(app, 'today-ring-button');
  await app.until(() => has(app, 'today-sheet-revision'), 'Today');
  await app.until(() => has(app, 'home-set-goal-line'), 'the goal’s offer in Today');
  return { app, uid };
}

it('[HOME-12] [HOME-15] in Today, “Set a memorizing goal” closes Today and opens the goal’s sheet at once; saving keeps the goal', async () => {
  const { app, uid } = await todayOpen();
  expect(text(app, 'home-set-goal')).toBe('Set a memorizing goal');
  await press(app, 'home-set-goal');
  // Before the fix the sheet waited behind Today, which stayed up: nothing happened until Today was closed by hand.
  await app.until(() => has(app, 'goal-sheet'), 'the goal’s sheet, with Today still open');
  expect(has(app, 'today-sheet-revision')).toBe(false);
  expect(refusedModals()).toEqual([]);
  await press(app, 'goal-pages-1');
  await press(app, 'goal-save');
  await app.until(() => !has(app, 'goal-sheet'), 'the sheet to close');
  await app.untilSynced();
  expect((await getServerDoc(`users/${uid}`))?.memorizing).toMatchObject({ goal: { kind: 'pages', n: 1 } });
  // Today again: the offer is gone.
  await press(app, 'today-ring-button');
  await app.until(() => has(app, 'today-sheet-revision'), 'Today');
  expect(has(app, 'home-set-goal-line')).toBe(false);
  await app.close();
});

it('[HOME-12] [HOME-15] in Today, × closes Today, and Home’s bar says where a goal is set, with Undo', async () => {
  const { app, uid } = await todayOpen();
  await press(app, 'home-set-goal-dismiss');
  await app.until(() => !has(app, 'today-sheet-revision'), 'Today to close');
  await app.until(() => app.screen.queryByText('Still in Activity, under Memorization') != null, 'the bar on Home');
  expect(refusedModals()).toEqual([]);
  await app.untilSynced();
  expect((await getServerDoc(`users/${uid}`))?.memorizing).toMatchObject({ goal: null, hidden: true });
  await app.close();
});
