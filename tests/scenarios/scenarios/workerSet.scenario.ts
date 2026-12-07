// The suite's own: each of Jest's workers has its own emulators in CI (harness/perWorker.sh, harness/workerSet.js), so a
// bulk delete in one file can't deadlock the Firestore emulator under another file's phone (Dec 7 2026: an account
// deletion stopped for 55 s beside surahSets; #1339's thread dumps).
const { sets, pick } = require('../harness/workerSet') as {
  sets: (env?: Record<string, string | undefined>) => string[];
  pick: (all: string[], worker: number) => Record<string, string> | null;
};

const ONE = '127.0.0.1:8080|127.0.0.1:9099|127.0.0.1:9199|127.0.0.1:5001';
const TWO = '127.0.0.1:21000|127.0.0.1:21001|127.0.0.1:21002|127.0.0.1:21006';

it('worker 1 has the first set, worker 2 the second, and more workers go round them; one set changes nothing', () => {
  expect(pick([ONE, TWO], 1)).toEqual({
    FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:9199',
    REVISELY_FUNCTIONS_EMULATOR: '127.0.0.1:5001',
  });
  expect(pick([ONE, TWO], 2)?.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:21000');
  expect(pick([ONE, TWO], 2)?.REVISELY_FUNCTIONS_EMULATOR).toBe('127.0.0.1:21006');
  expect(pick([ONE, TWO], 3)?.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:8080');
  expect(pick([ONE], 2)).toBeNull();
  expect(sets({ REVISELY_EMU_SET_1: ONE })).toEqual([ONE]);
  expect(sets({})).toEqual([]);
});

const two = sets().length >= 2;

(two ? it : it.skip)('in CI this file’s emulators are its worker’s own: what it writes is not in the other worker’s', async () => {
  const all = sets();
  const worker = Number(process.env.JEST_WORKER_ID || 1);
  const mine = pick(all, worker)!;
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe(mine.FIRESTORE_EMULATOR_HOST);
  expect(process.env.REVISELY_FUNCTIONS_EMULATOR).toBe(mine.REVISELY_FUNCTIONS_EMULATOR);
  const other = pick(all, worker + 1)!.FIRESTORE_EMULATOR_HOST;
  expect(other).not.toBe(mine.FIRESTORE_EMULATOR_HOST);
  const doc = `projects/demo-revisely/databases/(default)/documents/workerSet/w${worker}-${Date.now()}`;
  const auth = { Authorization: 'Bearer owner' };
  const put = await fetch(`http://${mine.FIRESTORE_EMULATOR_HOST}/v1/${doc}`, {
    method: 'PATCH',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { worker: { integerValue: String(worker) } } }),
  });
  expect(put.status).toBe(200);
  expect((await fetch(`http://${mine.FIRESTORE_EMULATOR_HOST}/v1/${doc}`, { headers: auth })).status).toBe(200);
  expect((await fetch(`http://${other}/v1/${doc}`, { headers: auth })).status).toBe(404);
});
