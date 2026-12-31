// Activity's first visit builds only what it shows (BEHAVIOUR.md TAB-7). Every signed-in account has Activity's sections,
// yet until Dec 18 2026 the screen also built every item and day of the calendar view that came before them, and showed
// none: about half a second of the JavaScript thread on the first tap of the Activity tab on CI's Android emulator, with
// 305 pages of history (a Hermes profile of the tap; Majd, on his Android phone: "it's still rly slow navigating around
// the app especially when i click and switch through the tabs"). And each page's surahs were found by a filter over all
// 114 surahs on every call; they are found once now, each caller getting its own copy.

import type { ReactElement } from 'react';
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { Home } from '../harness/screens';
import { Phone, type Booted, revoMomentSeen } from '../harness/phone';

/** Home and the real Activity behind it, counting the calls that build the calendar view's items and days. */
function homeAndActivity(built: { items: number; days: number }) {
  return (mods: Booted): ReactElement => {
    const { React, require: req } = mods;
    const items = req<{ buildActivityItems: (...a: unknown[]) => unknown }>('src/lib/activityItems');
    const buildItems = items.buildActivityItems;
    items.buildActivityItems = (...a: unknown[]) => {
      built.items += 1;
      return buildItems(...a);
    };
    const days = req<{ buildActivityDays: (...a: unknown[]) => unknown }>('src/lib/activity');
    const buildDays = days.buildActivityDays;
    days.buildActivityDays = (...a: unknown[]) => {
      built.days += 1;
      return buildDays(...a);
    };
    const { NavigationContainer } = req<any>('@react-navigation/native');
    const { createNativeStackNavigator } = req<any>('@react-navigation/native-stack');
    const Dashboard = req<any>('src/screens/main/DashboardScreen').default;
    const Activity = req<any>('src/screens/activity/ActivityScreen').default;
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
          h(Stack.Screen, { name: 'Dashboard', component: Dashboard }),
          h(Stack.Screen, { name: 'Activity', component: Activity }),
          ...['Settings', 'ActiveRevision', 'ActivityDay', 'ActivitySection', 'ActivityAll', 'ActivityMonth', 'ActivityRamadan', 'PlanEdit', 'PlanDayEdit', 'Memorization', 'Insights', 'QuranReader', 'PagesByStrength', 'ListenBack', 'LastRevised'].map(
            (name) => h(Stack.Screen, { key: name, name, component: Elsewhere }),
          ),
        ),
      ),
    );
  };
}

describe('Activity’s first visit', () => {
  it('[TAB-7] draws its sections without building the old calendar view’s items and days', async () => {
    setZone(ZONES.london);
    setNow('2026-11-21 19:00');
    const phone = new Phone();
    const made = await newAccount(phone, { memorized: pagesRange(542, 604), user: { dailyPageCapacity: 20 } });
    await made.untilSynced();
    await made.close();
    revoMomentSeen(phone, made.uid);

    const built = { items: 0, days: 0 };
    const app = await phone.open(homeAndActivity(built));
    await new Home(app).ready();
    const { navigation } = app.mods.require<{ navigation: { current: any } }>('./navRef');
    await app.act(async () => {
      navigation.current.navigate('Activity');
    });
    await app.until(() => app.screen.queryByTestId('activity-v2') != null, 'Activity');
    await app.idle(300);
    expect(built).toEqual({ items: 0, days: 0 });
    await app.close();
  });

  it('[TAB-7] each page’s surahs are found once, and what one caller does with its list never reaches the next', () => {
    const { getSurahsForPage } = require('../../../src/lib/quranData') as typeof import('../../../src/lib/quranData');
    const first = getSurahsForPage(1);
    expect(first).toEqual([{ number: 1, name: expect.any(String), nameArabic: expect.any(String) }]);
    // A page with several surahs keeps them all, in order.
    const both = getSurahsForPage(604).map((s) => s.number);
    expect(both).toEqual([112, 113, 114]);
    first[0].number = 99;
    first.push({ number: 98, name: 'x', nameArabic: 'x' });
    expect(getSurahsForPage(1).map((s) => s.number)).toEqual([1]);
    expect(getSurahsForPage(604).map((s) => s.number)).toEqual([112, 113, 114]);
  });

  it('[TAB-7] Coverage’s shelf works out each page’s recency once, for its pages and both of its views', () => {
    const { shelfOf } = require('../../../src/lib/shelf/books') as typeof import('../../../src/lib/shelf/books');
    const { lastRevisedRows } = require('../../../src/lib/lastRevised') as typeof import('../../../src/lib/lastRevised');
    const { shiftDay } = require('../../../src/lib/dayKeys') as typeof import('../../../src/lib/dayKeys');
    const { getPagesForJuz } = require('../../../src/lib/quranData') as typeof import('../../../src/lib/quranData');
    const today = '2026-12-01';
    const memorized = [1, 2, 30].flatMap(getPagesForJuz);
    // Some pages never revised, the rest a few days to a month ago.
    const last = (p: number) => (p % 7 === 0 ? null : shiftDay(today, -(p % 30)));
    const input = { memorized, last, since: () => shiftDay(today, -60), today, cycleDays: 23 };
    const asked = new Map<number, number>();
    const shelf = shelfOf({ ...input, last: (p: number) => (asked.set(p, (asked.get(p) ?? 0) + 1), last(p)) });
    expect(asked.size).toBe(memorized.length);
    expect(Math.max(...asked.values())).toBe(1);
    // The same shelf: each book and surah dated by its own pages, as Last revised has them.
    const juz = new Map(lastRevisedRows('juz', input).map((r) => [r.number, r.oldest]));
    for (const b of shelf.books) expect(b.oldest).toEqual(juz.get(b.number));
    const surahs = new Map(lastRevisedRows('surah', input).map((r) => [r.number, r.oldest]));
    expect(shelf.surahs.size).toBe(surahs.size);
    for (const [n, part] of shelf.surahs) expect(part.oldest).toEqual(surahs.get(n));
  });
});
