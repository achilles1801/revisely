// Each Jest worker its own emulators (harness/perWorker.sh): worker 1 the first set, worker 2 the second, and so on round
// the sets. Runs first of the setup files, before anything reads the emulators' addresses. With one set (a local run,
// --runInBand) nothing changes. Why: a bulk delete beside another file's phone deadlocks the Firestore emulator
// (perWorker.sh).

/** The sets from the environment, each "firestore|auth|storage|functions". */
function sets(env = process.env) {
  return [env.REVISELY_EMU_SET_1, env.REVISELY_EMU_SET_2].filter(Boolean);
}

/** The addresses worker `worker` (Jest's JEST_WORKER_ID, from 1) uses, or null with fewer than two sets. */
function pick(all, worker) {
  if (all.length < 2) return null;
  const [firestore, auth, storage, functions] = all[(Math.max(1, worker) - 1) % all.length].split('|');
  return {
    FIRESTORE_EMULATOR_HOST: firestore,
    FIREBASE_AUTH_EMULATOR_HOST: auth,
    FIREBASE_STORAGE_EMULATOR_HOST: storage,
    REVISELY_FUNCTIONS_EMULATOR: functions,
  };
}

const mine = pick(sets(), Number(process.env.JEST_WORKER_ID || 1));
if (mine) Object.assign(process.env, mine);

module.exports = { sets, pick };
