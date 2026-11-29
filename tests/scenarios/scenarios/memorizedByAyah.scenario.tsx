// The memorized pickers mark by the ayah (BEHAVIOUR.md MEM-13; Revisely Dev; Majd, Nov 28 2026: "ticking a surah as
// memorized means they literally only memorized that surah. we just need to understand and take into account that
// multiple surahs can be on the same page and those edge cases"). Setup's "Choose by surah" and Memorized pages in
// Settings, through the real screens, against the emulators: the Quran's last page holds Al-Ikhlas, Al-Falaq and An-Nas;
// Al-Qalam runs from partway down page 564 (after Al-Mulk) to partway down 566 (before Al-Haqqah).

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange, saveCustomPlan } from '../harness/account';
import { createAccountPartWay } from '../harness/admin';
import { getServerDoc } from '../harness/serverDocs';
import { Home, Onboarding, flatText, onboardingFlow } from '../harness/screens';
import { Phone, type Booted, type OpenApp, ramadanIntroSeen, revoMomentSeen } from '../harness/phone';
import { surahAyahs } from '../../../src/lib/beginner/surahs';

jest.mock('../../../src/lib/release/memorizedInSettings', () => ({
  ...jest.requireActual('../../../src/lib/release/memorizedInSettings'),
  memorizedInSettingsEnabled: () => true,
}));
jest.mock('../../../src/lib/release/surahPicksByAyah', () => ({
  ...jest.requireActual('../../../src/lib/release/surahPicksByAyah'),
  surahPicksByAyahEnabled: () => true,
}));

const MONDAY = '2026-11-02';
const newEmail = () => `byayah-${Date.now()}-${Math.round(Math.random() * 1e6)}@example.com`;
const AYAHS = (sura: number) => surahAyahs(sura);

/** Home with the real Settings and Memorized pages behind it, as Revisely Dev. */
function devStack(mods: Booted): ReactElement {
  const { React, require: req } = mods;
  req<{ default: { expoConfig: { extra: Record<string, unknown> } } }>('expo-constants').default.expoConfig.extra.variant = 'dev';
  const { NavigationContainer } = req<any>('@react-navigation/native');
  const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
  const nav = req<{ navigation: { current: unknown } }>('./navRef');
  const { ReadingTimerProvider } = req<any>('src/context/ReadingTimerContext');
  const Stack = createNativeStackNavigator();
  const h = React.createElement;
  const Elsewhere = () => null;
  return h(
    ReadingTimerProvider,
    null,
    h(
      NavigationContainer,
      { ref: (r: unknown) => (nav.navigation.current = r) },
      h(
        Stack.Navigator,
        { screenOptions: { headerShown: false, animation: 'none' } },
        h(Stack.Screen, { name: 'Dashboard', component: req<any>('src/screens/main/DashboardScreen').default }),
        h(Stack.Screen, { name: 'Memorization', component: req<any>('src/screens/main/MemorizationScreen').default }),
        ...['Settings', 'ActiveRevision', 'Activity', 'ActivityDay', 'PlanEdit', 'PlanDayEdit', 'ActivityAll', 'Insights', 'QuranReader', 'LastRevised', 'ActivityMonth', 'ActivitySection'].map(
          (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
        ),
      ),
    ),
  );
}

const has = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID) != null;
const text = (app: OpenApp, testID: string) => {
  const el = app.screen.queryByTestId(testID);
  return el ? flatText(el).replace(/ /g, ' ') : null;
};
const checked = (app: OpenApp, testID: string) => app.screen.queryByTestId(testID)?.props.accessibilityState?.checked;
const page = (app: OpenApp, n: number) => app.app.pages.find((p) => p.pageNumber === n)!;

async function tap(app: OpenApp, testID: string): Promise<void> {
  await app.until(() => app.screen.queryByTestId(testID) != null, testID);
  await app.act(async () => {
    app.mods.rtl.fireEvent.press(app.screen.getByTestId(testID));
  });
  await app.idle(50);
}

/** "When did you memorize these?" answered with `answer`; whether it was asked. */
function answerWhen(app: OpenApp, answer: string): { asked: boolean } {
  const { Alert } = app.mods.require<typeof import('react-native')>('react-native');
  const seen = { asked: false };
  (Alert as { alert: unknown }).alert = (title: string, _m?: string, buttons?: { text?: string; onPress?: () => void }[]) => {
    if (title !== 'When did you memorize these?') return;
    seen.asked = true;
    buttons?.find((b) => b.text === answer)?.onPress?.();
  };
  return seen;
}

/** An account made as the app makes one (pages saved whole, by the page), on Memorized pages by surah. */
async function editorOn(memorized: number[]): Promise<{ phone: Phone; app: OpenApp }> {
  setZone(ZONES.chicago);
  setNow(`${MONDAY} 08:00`);
  const phone = new Phone();
  const made = await newAccount(phone, { memorized, user: { dailyPageCapacity: 5 } });
  const uid = made.uid;
  await made.untilSynced();
  await made.close();
  revoMomentSeen(phone, uid);
  ramadanIntroSeen(phone);
  setNow(`${MONDAY} 09:00`);
  const app = await phone.open(devStack);
  await new Home(app).ready();
  const { navigation } = app.mods.require<{ navigation: { current: any } }>('./navRef');
  await app.act(async () => navigation.current.navigate('Memorization'));
  await tap(app, 'memorized-mode-chapter');
  return { phone, app };
}

/** Setup with "Part of it": Al-Fatihah's page to start, `juz` tapped in the grid, then `surahs` ticked in "Choose by surah", and on to the end. */
async function setUpPart(surahs: number[], juz: number[] = []): Promise<OpenApp> {
  setZone(ZONES.london);
  setNow(`${MONDAY} 08:00`);
  const email = newEmail();
  createAccountPartWay(email, 'scenario-password', 604);
  const phone = new Phone('phone');
  const app = await phone.open(onboardingFlow);
  await app.act(() => app.auth.signIn(email, 'scenario-password'));
  await app.until(() => app.app.pages.length === 604, 'the pages');
  const flow = new Onboarding(app);
  await flow.press('welcome-begin');
  await flow.reach('journey-select');
  await flow.press('journey-part');
  await flow.reach('juz-selection');
  await app.until(() => flow.summary() === '1 page chosen', 'Al-Fatihah to start chosen');
  for (const j of juz) await flow.tapJuz(j);
  await flow.press('juz-by-surah');
  for (const s of surahs) {
    await flow.reach(`surah-${s}-check`);
    await flow.press(`surah-${s}-check`);
  }
  // Each surah on the last page marks itself alone (its neighbours' marks as they are).
  if (juz.length === 0) for (const s of [112, 113, 114]) expect([s, checked(app, `surah-${s}-check`)]).toEqual([s, surahs.includes(s)]);
  else for (const s of [112, 113, 114]) expect([s, checked(app, `surah-${s}-check`)]).toEqual([s, !surahs.includes(s)]);
  await flow.press('juz-by-surah-done');
  await flow.press('juz-continue');
  await flow.reach('daily-amount');
  await flow.press('amount-continue');
  await flow.reach('day-start');
  await flow.press('day-midnight');
  await flow.reach('reminder');
  await flow.press('reminder-off');
  await app.until(() => app.app.onboardingComplete, 'onboarding to complete');
  await app.untilSynced();
  return app;
}

describe('[MEM-13] the memorized pickers mark by the ayah (Revisely Dev)', () => {
  it('setup’s Choose by surah: An-Nas alone is its six ayahs; with Al-Falaq, two surahs; with Al-Ikhlas too, the page whole', async () => {
    // One surah on a shared page.
    const one = await setUpPart([114]);
    expect(page(one, 1).status).toBe('memorized');
    expect(page(one, 604)).toMatchObject({ status: 'in_progress', verses: AYAHS(114) });
    expect(one.app.pages.filter((p) => p.status !== 'not_memorized').map((p) => p.pageNumber)).toEqual([1, 604]);
    expect((await getServerDoc(`users/${one.uid}/pages/604`))?.verses).toEqual(AYAHS(114));
    await one.close();

    // Two, then all three: the page's last ayah makes it memorized (MEM-1).
    const two = await setUpPart([114, 113]);
    expect(page(two, 604)).toMatchObject({ status: 'in_progress', verses: [...AYAHS(113), ...AYAHS(114)] });
    await two.close();
    const all = await setUpPart([114, 113, 112]);
    expect(page(all, 604).status).toBe('memorized');
    await all.close();
  });

  it('many: Juz 30 in the grid is every ayah on its pages; An-Nas off again in Choose by surah leaves Al-Ikhlas and Al-Falaq', async () => {
    const app = await setUpPart([114], [30]);
    expect(app.app.pages.filter((p) => p.status === 'memorized').map((p) => p.pageNumber)).toEqual([1, ...pagesRange(582, 603)]);
    expect(page(app, 604)).toMatchObject({ status: 'in_progress', verses: [...AYAHS(112), ...AYAHS(113)] });
    await app.close();
  });

  it('an account saved by the page shows every surah on a whole page ticked; taking Al-Falaq off leaves the other two, and nothing else is rewritten', async () => {
    const { app } = await editorOn(pagesRange(582, 604));
    // Saved by the page, before MEM-13: the last page whole, so all three show as memorized.
    for (const s of [112, 113, 114]) expect([s, checked(app, `memorized-surah-${s}-check`), text(app, `memorized-surah-${s}-value`)]).toEqual([s, true, 'All']);
    const before = await getServerDoc(`users/${app.uid}/pages/603`);
    await tap(app, 'memorized-surah-113-check');
    expect([checked(app, 'memorized-surah-113-check'), checked(app, 'memorized-surah-112-check'), checked(app, 'memorized-surah-114-check')]).toEqual([
      false,
      true,
      true,
    ]);
    expect(text(app, 'memorized-save')).toBe('Save 1 change');
    const when = answerWhen(app, 'Today');
    await tap(app, 'memorized-save');
    await app.until(() => page(app, 604).status === 'in_progress', 'the last page partly memorized');
    await app.untilSynced();
    // Nothing was added, so it wasn't asked; Al-Ikhlas and An-Nas stay, the rest as it was.
    expect(when.asked).toBe(false);
    expect(page(app, 604).verses).toEqual([...AYAHS(112), ...AYAHS(114)]);
    expect(await getServerDoc(`users/${app.uid}/pages/603`)).toEqual(before);
    expect(app.app.pages.filter((p) => p.status === 'memorized').map((p) => p.pageNumber)).toEqual(pagesRange(582, 603));
    await app.close();
  });

  it('a surah, then its whole page, then the surah off: the page’s other surahs stay, logged on today by their ayahs', async () => {
    const { phone, app } = await editorOn([]);
    await tap(app, 'memorized-surah-114-check');
    expect([checked(app, 'memorized-surah-114-check'), checked(app, 'memorized-surah-113-check')]).toEqual([true, false]);
    // Its page, whole, from An-Nas's own page: every surah on it.
    await tap(app, 'memorized-surah-114-open');
    await app.until(() => has(app, 'memorized-group-surah-114'), 'An-Nas');
    expect(app.screen.getByTestId('memorized-whole').props.value).toBe(true);
    await tap(app, 'memorized-page-114-604');
    // An-Nas off again with its Whole surah switch: Al-Ikhlas and Al-Falaq stay chosen.
    await app.act(async () => {
      app.mods.rtl.fireEvent(app.screen.getByTestId('memorized-whole'), 'valueChange', false);
    });
    await app.idle(50);
    expect(app.screen.getByTestId('memorized-whole').props.value).toBe(false);
    await tap(app, 'back');
    const when = answerWhen(app, 'Today');
    await tap(app, 'memorized-save');
    await app.until(() => page(app, 604).status === 'in_progress', 'the last page partly memorized');
    await app.untilSynced();
    expect(when.asked).toBe(true);
    expect(page(app, 604).verses).toEqual([...AYAHS(112), ...AYAHS(113)]);
    // Today's item holds those ayahs, not An-Nas's.
    const item = (await getServerDoc(`users/${app.uid}/memorizations/${MONDAY}`)) as { pages: number[]; verses?: number[] };
    expect(item.pages).toEqual([604]);
    expect(item.verses).toEqual([...AYAHS(112), ...AYAHS(113)]);
    await app.close();
    // The next day, Home names the day by what's memorized on the page (MEM-4): Al-Ikhlas, never An-Nas.
    setNow('2026-11-03 09:00');
    const next = await phone.open(devStack);
    const home = new Home(next);
    await home.ready();
    await next.until(() => /^Starts at Al-Ikhlas/.test((home.title() ?? '').replace(/[\u2011\u00a0]/g, (c) => (c === '\u00a0' ? ' ' : '-'))), 'Home by the memorized ayahs');
    await next.close();
  });

  it('a surah from partway down one page to partway down another: Al-Qalam’s own ayahs, its neighbours untouched; a custom plan drops what went', async () => {
    const { app } = await editorOn(pagesRange(562, 563));
    await saveCustomPlan(app, [[562, 563]]);
    await tap(app, 'memorized-surah-68-check');
    expect([checked(app, 'memorized-surah-68-check'), checked(app, 'memorized-surah-67-check'), checked(app, 'memorized-surah-69-check')]).toEqual([
      true,
      'mixed',
      false,
    ]);
    expect(text(app, 'memorized-surah-67-value')).toMatch(/^\d+ of 30 ayahs$/);
    answerWhen(app, "Before (don't log)");
    await tap(app, 'memorized-save');
    await app.until(() => page(app, 565).status === 'memorized', 'Al-Qalam saved');
    await app.untilSynced();
    expect(page(app, 564).verses).toEqual(AYAHS(68).filter((k) => page(app, 564).verses!.includes(k)));
    expect(page(app, 564).verses!.every((k) => Math.floor(k / 1000) === 68)).toBe(true);
    expect(page(app, 566)).toMatchObject({ status: 'in_progress' });
    expect(page(app, 566).verses!.every((k) => Math.floor(k / 1000) === 68)).toBe(true);
    // Before: no log. Taking Al-Mulk off empties 562 and 563: the custom plan drops them.
    expect(await getServerDoc(`users/${app.uid}/memorizations/${MONDAY}`)).toBeNull();
    await tap(app, 'memorized-surah-67-check');
    await tap(app, 'memorized-surah-67-check');
    answerWhen(app, "Before (don't log)");
    await tap(app, 'memorized-save');
    await app.until(() => page(app, 562).status === 'not_memorized', 'Al-Mulk taken off');
    await app.untilSynced();
    expect(page(app, 564).verses!.every((k) => Math.floor(k / 1000) === 68)).toBe(true);
    const user = (await getServerDoc(`users/${app.uid}`)) as { customPlan: { days: { pages: number[] }[] } | null };
    expect((user.customPlan?.days ?? []).flatMap((d) => d.pages)).not.toContain(562);
    await app.close();
  });
});
