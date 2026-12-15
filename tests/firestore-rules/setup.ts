import * as fs from 'fs';
import * as path from 'path';
import {
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';

const PROJECT_ID = 'revisley-rules-test';
const RULES_PATH = path.resolve(__dirname, '../../firestore.rules');
const STORAGE_RULES_PATH = path.resolve(__dirname, '../../storage.rules');

// The emulators' address, as `scripts/emulators.sh` (firebase emulators:exec) sets it;
// firebase.json's ports otherwise.
function hostPort(value: string | undefined, port: number): { host: string; port: number } {
  const m = /^(.*):(\d+)$/.exec(value ?? '');
  return m ? { host: m[1], port: Number(m[2]) } : { host: '127.0.0.1', port };
}

let testEnv: RulesTestEnvironment | undefined;

export async function getTestEnv(): Promise<RulesTestEnvironment> {
  if (!testEnv) {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules: fs.readFileSync(RULES_PATH, 'utf8'),
        ...hostPort(process.env.FIRESTORE_EMULATOR_HOST, 8080),
      },
      storage: {
        rules: fs.readFileSync(STORAGE_RULES_PATH, 'utf8'),
        ...hostPort(process.env.FIREBASE_STORAGE_EMULATOR_HOST, 9199),
      },
    });
    // Check only (never merge): the store apps (1.0.3, 1.0.4) always have the account's document before anything under
    // it (sign-up makes it). Seed it after each clear, except where the account's own document is under test.
    if (!/users\.test/.test(expect.getState().testPath ?? '')) {
      const env = testEnv;
      const clear = env.clearFirestore.bind(env);
      env.clearFirestore = async () => {
        await clear();
        await env.withSecurityRulesDisabled(async (ctx) => {
          const { doc, setDoc } = await import('firebase/firestore');
          for (const uid of ['alice', 'bob']) await setDoc(doc(ctx.firestore(), `users/${uid}`), { email: `${uid}@example.com` });
        });
      };
    }
  }
  return testEnv;
}

export async function cleanupTestEnv(): Promise<void> {
  if (testEnv) {
    await testEnv.cleanup();
    testEnv = undefined;
  }
}
