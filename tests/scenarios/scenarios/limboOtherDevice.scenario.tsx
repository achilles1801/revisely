// Pages changed and deleted on another device reach the app while its other reads come and go (BEHAVIOUR.md SYNC-10).
// Firestore's limbo scan is wrapped in the app's bundle (metro/firestoreLimbo.js), and in this suite's Firestore the
// same way (harness/firestoreTransform.js): it is skipped when nothing its listener reads has changed. A wrong skip
// would leave the pages listener holding a page the server changed or no longer has. Here the listener is the real one
// (the account's 604 pages), against the emulator.
import { setNow, setZone, ZONES } from '../harness/clock';
import { newAccount, pagesRange } from '../harness/account';
import { deleteServerDoc, setServerDoc } from '../harness/serverDocs';
import { Phone } from '../harness/phone';

type Counts = { scans: number; skips: number };
const counts = (): Counts => ({ ...((globalThis as unknown as { __reviselyLimbo?: Counts }).__reviselyLimbo ?? { scans: -1, skips: -1 }) });

it('[SYNC-10] a page changed and a page deleted on another device show, with the scan skipped for every read that isn’t the pages’', async () => {
  setZone(ZONES.chicago);
  setNow('2026-12-18 10:00');
  const phone = new Phone('this phone');
  const app = await newAccount(phone, { memorized: pagesRange(1, 20), user: { dailyPageCapacity: 5 } });
  await app.untilSynced();
  const page = (n: number) => app.app.pages.find((p) => p.pageNumber === n);
  expect(app.app.pages).toHaveLength(604);
  expect(page(5)?.status).toBe('memorized');
  // The wrapper is in this suite's Firestore, and the pages listener has been scanned.
  expect(counts().scans).toBeGreaterThan(0);

  // What a return to Home or Activity reads: a year of Activity's items, three times. News for those queries only.
  const service = app.mods.require<typeof import('../../../src/services/firestoreService')>('src/services/firestoreService');
  const read = () => app.act(async () => void (await service.getActivityItemsBetween('2026-01-01', '2026-12-31', undefined, true)));
  let had = counts();
  for (let i = 0; i < 3; i++) await read();
  expect(counts().skips).toBeGreaterThan(had.skips);

  // Another device takes page 5 out of what is memorized.
  await setServerDoc(`users/${app.uid}/pages/5`, { status: 'not_memorized' });
  await app.until(() => page(5)?.status === 'not_memorized', 'page 5 as the other device left it');
  expect(app.app.pages.filter((p) => p.status === 'memorized').map((p) => p.pageNumber)).toEqual(pagesRange(1, 20).filter((p) => p !== 5));

  // More reads, then the other device changes it back, and another page too: each shows.
  for (let i = 0; i < 3; i++) await read();
  await setServerDoc(`users/${app.uid}/pages/5`, { status: 'memorized' });
  await setServerDoc(`users/${app.uid}/pages/300`, { status: 'memorized' });
  await app.until(() => page(5)?.status === 'memorized' && page(300)?.status === 'memorized', 'pages 5 and 300 memorized again');

  // A page's document deleted on the server: it leaves the pages the app holds.
  had = counts();
  await deleteServerDoc(`users/${app.uid}/pages/604`);
  await app.until(() => !page(604), 'page 604 gone, as on the server');
  expect(counts().scans).toBeGreaterThan(had.scans);
  // And everything else is as it was.
  expect(page(603)).toBeDefined();
  expect(page(300)?.status).toBe('memorized');
  await app.close();
});
