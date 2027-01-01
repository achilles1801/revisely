// The automatic juz a day by the mushaf's own ajzaʼ (BEHAVIOUR.md, SCHED-2; Majd, Dec 31 2026: "the automatic juz a day
// should use real juz too"): a new account's from its first day; one made before keeps the days it has.

import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { Home, readerStack } from '../harness/screens';
import { Phone } from '../harness/phone';
import { deleteServerFields, getServerDoc } from '../harness/serverDocs';
import { plain } from '../harness/words';

// Al-'Ankabut (396–404) crosses from Juz 20 to Juz 21 at page 402. The day it is set up is day one.
const MEMORIZED = pagesRange(396, 427);
const JUZ_A_DAY = { scheduleMode: 'juz' as const, dailyJuzCount: 1 };

/** Each day's pages as Home's session has them, the app opened anew each morning. */
async function days(phone: Phone, mornings: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (const at of mornings) {
    setNow(at);
    const app = await phone.open(readerStack);
    const home = new Home(app);
    await home.ready();
    const session = await home.startSession();
    out.push(session.pages());
    await session.back();
    await app.untilSynced();
    await app.close();
  }
  return out;
}

it('[SCHED-2] a new account’s juz a day starts and ends with its juz: Juz 21 on page 402, on Home and in the session', async () => {
  setZone(ZONES.london);
  setNow('2027-01-04 08:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: MEMORIZED, user: JUZ_A_DAY });
  const uid = setup.app.user!.id;
  await setup.untilSynced();
  await setup.close();
  expect((await getServerDoc(`users/${uid}`))!.juzDays).toEqual({ by: 'mushaf' });

  expect(await days(phone, ['2027-01-04 09:00', '2027-01-05 09:00', '2027-01-06 09:00'])).toEqual([
    pagesRange(396, 401),
    pagesRange(402, 421),
    pagesRange(422, 427),
  ]);

  setNow('2027-01-08 09:00');
  const app = await phone.open(readerStack);
  const home = new Home(app);
  await home.ready();
  expect(plain(home.today())).toContain('Juz 21');
  await app.close();
});

it('[SCHED-2] an account from before keeps its days on this app, and saving its settings marks nothing', async () => {
  setZone(ZONES.london);
  setNow('2027-01-04 08:00');
  const phone = new Phone();
  const setup = await newAccount(phone, { memorized: MEMORIZED, user: JUZ_A_DAY });
  const uid = setup.app.user!.id;
  await setup.untilSynced();
  await setup.close();
  // As every account made before this release is on the server: no mark.
  await deleteServerFields(`users/${uid}`, ['juzDays']);

  // Al-'Ankabut whole on Juz 20's day, and Juz 21's from Ar-Rum's second page.
  expect(await days(phone, ['2027-01-04 09:00', '2027-01-05 09:00'])).toEqual([pagesRange(396, 404), pagesRange(405, 427)]);

  setNow('2027-01-06 09:00');
  const app = await phone.open(readerStack);
  await app.act(() => app.app.saveUser({ ...app.app.user!, dailyPageCapacity: 12 }));
  await app.untilSynced();
  await app.close();
  const saved = (await getServerDoc(`users/${uid}`))!;
  expect(saved.dailyPageCapacity).toBe(12);
  expect('juzDays' in saved).toBe(false);
});
