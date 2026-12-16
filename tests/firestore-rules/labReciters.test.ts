import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { getBytes, ref, uploadBytes } from 'firebase/storage';
import { getTestEnv, cleanupTestEnv } from './setup';

// Lab reciters (Revisely Dev, lib/labReciters): verse files in Storage under lab-reciters/, for accounts given the
// labReciters claim only.

const ALICE = 'alice';

describe('lab reciters: lab-reciters/', () => {
  let env: RulesTestEnvironment;
  beforeAll(async () => {
    env = await getTestEnv();
  });
  afterAll(async () => {
    await cleanupTestEnv();
  });

  it('read only with the labReciters claim, written only by the admin SDK', async () => {
    const path = 'lab-reciters/khedr/067001.mp3';
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(ref(ctx.storage(), path), new Uint8Array([1, 2, 3]));
    });
    const lab = env.authenticatedContext(ALICE, { labReciters: true }).storage();
    await assertSucceeds(getBytes(ref(lab, path)));
    // Revisely Dev is open to anyone with its link: signing in alone reads nothing, nor does another claim.
    await assertFails(getBytes(ref(env.authenticatedContext(ALICE).storage(), path)));
    await assertFails(getBytes(ref(env.authenticatedContext(ALICE, { labReciters: 'yes' }).storage(), path)));
    await assertFails(getBytes(ref(env.authenticatedContext(ALICE, { onDeviceBench: true }).storage(), path)));
    await assertFails(getBytes(ref(env.unauthenticatedContext().storage(), path)));
    await assertFails(uploadBytes(ref(lab, path), new Uint8Array([9])));
    await assertFails(uploadBytes(ref(lab, 'lab-reciters/khedr/001001.mp3'), new Uint8Array([9])));
  });
});
