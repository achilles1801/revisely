// Leaving Settings any way brings Home back with its tab bar (TAB-4). Majd, Dec 6 2026, Revisely Dev: "weird bug where my
// tabs disappear after leaving settings"; his Home had no tab bar, and Revo's button sat where it would above one.
// Edit schedule (opened from Settings › Revision) refused leaving with unsaved changes in a 'beforeRemove' listener,
// which can't refuse a native removal: a back swipe took the screen away natively while navigation kept it in front.
// Every swipe out of Settings after that left Edit schedule "in front" of the screen coming back, and on Home the tab
// bar stayed faded out (navigation/tabReveal) while Revo's button, shown on Edit schedule too, stayed. The swipe here is
// the native stack's own events, in the order iOS sends them, and iOS's rule: a screen whose removal is prevented
// (`preventNativeDismiss`) isn't taken away; the swipe is cancelled and the screen told so.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { markPreviewTester } from '../harness/admin';
import { Home } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';

/** The app's tabs as MainNavigator mounts them (with Revo), under the sheets' provider. */
function mainTabs(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { MainNavigator } = req<any>('src/navigation/MainNavigator');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { navigationRef } = req<any>('src/navigation/navigationRef');
  const ref = (r: unknown) => {
    nav.navigation.current = r;
    navigationRef.current = r;
  };
  // As App.tsx has it: Edit schedule's sheets need it.
  const { BottomSheetModalProvider } = req<any>('@gorhom/bottom-sheet');
  return React.createElement(BottomSheetModalProvider, null, React.createElement(NavigationContainer, { ref }, React.createElement(MainNavigator)));
}

type Nav = { getCurrentRoute: () => { name: string; params?: { page?: string } } | undefined };
type Host = { type: unknown; props: Record<string, any>; findAll: (f: (n: Host) => boolean) => Host[] };
const navOf = (app: OpenApp) => app.mods.require<{ navigation: { current: Nav } }>('./navRef').navigation.current;
const at = (app: OpenApp) => {
  const r = navOf(app).getCurrentRoute();
  return r?.params?.page ? `${r.name}:${r.params.page}` : r?.name;
};

/** Home's tab bar, there and not faded out. */
function barShown(app: OpenApp): boolean {
  if (app.screen.queryByTestId('tab-bar-v2') == null) return false;
  const area = app.screen.getByTestId('tab-bar-area');
  const flat = [area.props.style].flat(Infinity).filter(Boolean) as { opacity?: unknown }[];
  return !flat.some((s) => s.opacity !== undefined);
}

async function press(app: OpenApp, id: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(id) != null, id, 15_000);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(id));
  });
  await app.idle(300);
}

/**
 * The native stack Home is in, as iOS holds it: its screens bottom first, less those iOS has taken away. A screen
 * navigation still has after iOS took it away isn't on the phone's screen any more: the next swipe starts from the one
 * under it, as a finger would.
 */
const goneNatively = new Set<string>();
function homeScreens(app: OpenApp): Host[] {
  const root = app.screen.UNSAFE_root as unknown as Host;
  const stacks = root.findAll((n) => typeof n.type === 'string' && /ScreenStack$/.test(n.type) && !/Header/.test(n.type));
  const stack = stacks.find((s) => s.findAll((n) => n.props.testID === 'home-v2').length > 0);
  if (!stack) throw new Error('Home’s stack not found');
  const screens = stack.findAll((n) => typeof n.type === 'string' && /Screen$/.test(n.type) && typeof n.props.onDismissed === 'function');
  return screens.filter((n) => !goneNatively.has(n.props.screenId));
}

/** A back swipe from the top screen, as iOS does it: completed, or cancelled when its removal is prevented. */
async function swipeBack(app: OpenApp): Promise<void> {
  const screens = homeScreens(app);
  const top = screens[screens.length - 1];
  const below = screens[screens.length - 2];
  const ev = { nativeEvent: {} };
  await app.act(async () => {
    below.props.onWillAppear?.(ev);
    top.props.onWillDisappear?.(ev);
  });
  await app.idle(100);
  await app.act(async () => {
    if (top.props.preventNativeDismiss) {
      below.props.onWillDisappear?.(ev);
      top.props.onGestureCancel?.(ev);
      top.props.onWillAppear?.(ev);
      top.props.onAppear?.(ev);
      below.props.onDisappear?.(ev);
      top.props.onNativeDismissCancelled?.({ nativeEvent: { dismissCount: 1 } });
    } else {
      goneNatively.add(top.props.screenId);
      top.props.onDisappear?.(ev);
      below.props.onAppear?.(ev);
      top.props.onDismissed?.({ nativeEvent: { dismissCount: 1 } });
    }
  });
  await app.idle(300);
}

/** Settings' Back arrow on whatever page shows. */
const backArrow = (app: OpenApp) => press(app, 'back');

it('[TAB-4] leaving Settings by Back, by a swipe, from its pages and from Edit schedule with changes, Home has its tab bar', async () => {
  setZone(ZONES.london);
  setNow('2026-12-06 16:00');
  const phone = new Phone();
  let app = await newAccount(phone, { memorized: pagesRange(542, 604), user: { dailyPageCapacity: 5 } });
  const uid = app.uid;
  await app.untilSynced();
  await app.close();
  await markPreviewTester(uid);
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  app = await phone.open(mainTabs);
  await app.until(() => app.app.user?.previewTester === true, 'the account to be a tester');
  await new Home(app).ready();
  await app.until(() => barShown(app), 'the tab bar on Home');
  // Answers "Discard changes?" with Keep editing first, then Discard.
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  let answer: 'keep' | 'discard' = 'keep';
  (Alert as { alert: unknown }).alert = (_t: string, _m?: string, buttons?: { style?: string; onPress?: () => void }[]) =>
    buttons?.find((b) => (answer === 'keep' ? b.style === 'cancel' : b.style === 'destructive'))?.onPress?.();

  // Back.
  await press(app, 'open-settings');
  await backArrow(app);
  await app.until(() => at(app) === 'Dashboard', 'Home after Back');
  expect(barShown(app)).toBe(true);

  // A swipe.
  await press(app, 'open-settings');
  await swipeBack(app);
  expect(at(app)).toBe('Dashboard');
  expect(barShown(app)).toBe(true);

  // From a page of it: a swipe to Settings, then one to Home.
  await press(app, 'open-settings');
  await press(app, 'settings-page-testing');
  expect(at(app)).toBe('Settings:testing');
  await swipeBack(app);
  await swipeBack(app);
  expect(at(app)).toBe('Dashboard');
  expect(barShown(app)).toBe(true);

  // From Edit schedule with a change: the swipe is refused there and asks; kept, it stays; then Back and Discard.
  await press(app, 'open-settings');
  await press(app, 'settings-page-revision');
  await press(app, 'settings-schedule');
  await app.until(() => at(app) === 'PlanEdit', 'Edit schedule');
  await press(app, 'plan-add-day');
  // A swipe back from it, its changes kept when it asks.
  await swipeBack(app);
  // Then out the way a person would: Edit schedule still on the screen, its Back and Discard; then swipes to Home.
  const nav = navOf(app) as Nav & { goBack: () => void };
  if (homeScreens(app).length === 4 && at(app) === 'PlanEdit') {
    answer = 'discard';
    await app.act(async () => nav.goBack());
    await app.idle(300);
    answer = 'keep';
  }
  while (homeScreens(app).length > 1) await swipeBack(app);
  // Home on the phone, with its tab bar; and in navigation too.
  await app.until(() => barShown(app), 'the tab bar on Home after Settings', 3_000);
  expect(at(app)).toBe('Dashboard');
  await app.close();
});
