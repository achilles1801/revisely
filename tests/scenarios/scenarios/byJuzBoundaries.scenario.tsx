// A plan made By Juz (Edit schedule → Create new plan) goes by the mushaf's own ajzaʼ (BEHAVIOUR.md, SCHED-2; Majd,
// Dec 30 2026: "use the real juz boundaries"): what each day holds, and what Home, the end card and Activity call it.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange, saveCustomPlan } from '../harness/account';
import { flatText, Home, readerStack } from '../harness/screens';
import { Phone } from '../harness/phone';
import type { OpenApp } from '../harness/phone';
import { plain } from '../harness/words';

/** All activity's session rows, newest first, as one line of text each. */
async function allActivity(app: OpenApp, count: number): Promise<string[]> {
  const nav = app.mods.require<{ navigation: { current: any } }>('./navRef').navigation;
  await app.act(async () => nav.current.navigate('ActivityAll'));
  const rows = () => app.screen.queryAllByTestId(/^item-revision-(?!.*-menu$)/).map((el: unknown) => plain(flatText(el)));
  await app.until(() => rows().length === count, `${count} sessions in All activity`);
  return rows();
}

it('[SCHED-2] [SESS-5] By Juz from Juz 21: today is 402–421, and Al-Kahf, which crosses a juz, takes two days with names that say so', async () => {
  // Al-Kahf (293–304) crosses from Juz 15 to Juz 16 at page 302; Juz 21 is 402–421.
  setZone(ZONES.london);
  setNow('2026-11-02 20:00');
  const phone = new Phone();
  let app = await newAccount(phone, { memorized: [...pagesRange(293, 304), ...pagesRange(402, 421)], user: { dailyPageCapacity: 5 } });
  setNow('2026-11-03 08:00');
  const { buildJuzPlanFromStart } = app.mods.require<typeof import('../../../src/lib/planBuilder')>('src/lib/planBuilder');
  await saveCustomPlan(app, buildJuzPlanFromStart(app.app.pages.filter((p) => p.status === 'memorized'), { startPage: 402 }));
  await app.untilSynced();
  await app.close();

  // Home says where the day starts; the end card names the whole of it, and Activity too, in its short form.
  const days: { at: string; pages: number[]; home: string; endCard: string; activity: string }[] = [
    { at: '2026-11-03 09:00', pages: pagesRange(402, 421), home: 'Juz 21', endCard: 'Juz 21', activity: 'Juz 21' },
    { at: '2026-11-04 09:00', pages: pagesRange(293, 301), home: 'Starts at Al-Isra, last page to Al-Kahf · Juz 15', endCard: 'Al-Isra to Al-Kahf', activity: 'Al-Isra to Al-Kahf' },
    { at: '2026-11-05 09:00', pages: pagesRange(302, 304), home: 'Juz 16', endCard: 'Al-Kahf, last 3 pages', activity: 'End of Al-Kahf' },
  ];
  for (const [i, day] of days.entries()) {
    setNow(day.at);
    app = await phone.open(readerStack);
    const home = new Home(app);
    await home.ready();
    expect(plain(home.today())).toContain(day.home);
    const session = await home.startSession();
    expect(session.pages()).toEqual(day.pages);
    await session.swipeThrough();
    expect(plain(session.endCard())).toContain(day.endCard);
    await session.back();
    await app.untilSynced();
    expect((await allActivity(app, i + 1))[0]).toContain(day.activity);
    await app.close();
  }
});
