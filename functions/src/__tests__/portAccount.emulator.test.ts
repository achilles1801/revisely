/**
 * scripts/port-account.js (one person's account from Revisely Dev into production) and its undo, restore-account.js
 * --exact, run as they are run, against the Auth, Firestore and Storage emulators: two projects, the same sign-in in
 * each. Skipped unless the emulators run:
 *   cd functions && bash ../scripts/emulators.sh exec auth,firestore,storage demo-revisely 'npx jest --runInBand portAccount'
 * The target is the emulators' own project, so the store app's writes after the copy meet firestore.rules.
 */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { deleteApp, initializeApp, App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Firestore, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const port = require('../../scripts/port-account.js');

const ON =
  !!process.env.FIRESTORE_EMULATOR_HOST &&
  !!process.env.FIREBASE_AUTH_EMULATOR_HOST &&
  !!process.env.FIREBASE_STORAGE_EMULATOR_HOST;
const run = ON ? describe : describe.skip;
const SCRIPTS = path.join(__dirname, '..', '..', 'scripts');
const FROM = 'demo-revisely-dev';
const TO = 'demo-revisely';
const EMAIL = 'port-test@example.com';

it('drops exactly the voices Revisely Dev alone plays (src/lib/labReciters.ts)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'src', 'lib', 'labReciters.ts'), 'utf8');
  const block = src.slice(
    src.indexOf('export const LAB_RECITERS'),
    src.indexOf('];', src.indexOf('export const LAB_RECITERS')),
  );
  const ids = [...block.matchAll(/^ {4}id: '([^']+)'/gm)].map((m) => m[1]);
  expect(ids.length).toBeGreaterThan(0);
  expect([...port.LAB_RECITERS].sort()).toEqual(ids.sort());
});

it('names the source uid as the target’s everywhere: values, keys and reference paths', () => {
  expect(
    port.remap(
      { uid: 'D1', [`by-D1`]: ['users/D1/x'], ref: { __type: 'ref', path: 'users/D1/sessions/a' }, n: 3 },
      'D1',
      'P2',
    ),
  ).toEqual({
    uid: 'P2',
    'by-P2': ['users/P2/x'],
    ref: { __type: 'ref', path: 'users/P2/sessions/a' },
    n: 3,
  });
  expect(port.collectionOf('/revoChats/c1/messages/m1')).toBe('revoChats/messages');
});

/** An ID token the Firestore emulator takes as the account's own (unsigned). */
function tokenFor(uid: string): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
    iss: `https://securetoken.google.com/${TO}`,
    aud: TO,
    auth_time: now,
    user_id: uid,
    sub: uid,
    iat: now,
    exp: now + 3600,
    email: EMAIL,
    email_verified: true,
    firebase: { identities: {}, sign_in_provider: 'google.com' },
  })}.`;
}

/** One write as the app makes it (an update of some fields, updatedAt the server's time): the HTTP status. */
async function appWrites(uid: string, docPath: string, fields: Record<string, unknown>): Promise<number> {
  const name = `projects/${TO}/databases/(default)/documents/${docPath}`;
  const res = await fetch(
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${TO}/databases/(default)/documents:commit`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenFor(uid)}` },
      body: JSON.stringify({
        writes: [
          {
            update: { name, fields },
            updateMask: { fieldPaths: Object.keys(fields) },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: true },
          },
        ],
      }),
    },
  );
  return res.status;
}

run('copying an account from Revisely Dev into production, and back', () => {
  let from: App;
  let to: App;
  let src: Firestore;
  let dst: Firestore;
  let D: string;
  let P: string;
  let out: string;
  const created = Timestamp.fromMillis(Date.parse('2026-11-08T10:00:00Z'));
  const devCreated = Timestamp.fromMillis(Date.parse('2026-11-14T21:00:00Z'));
  const at = Timestamp.fromMillis(Date.parse('2026-12-15T12:00:00Z'));
  const audio = Buffer.from('dev audio, page 585');
  const oldAudio = Buffer.from('production audio');

  const env = { ...process.env };
  const script = (name: string, args: string[], extra: Record<string, string> = {}) =>
    execFileSync('node', [path.join(SCRIPTS, name), ...args], {
      cwd: path.join(SCRIPTS, '..'),
      env: { ...env, ...extra },
      encoding: 'utf8',
      stdio: 'pipe',
    });
  const portArgs = () => [EMAIL, '--from-project', FROM, '--to-project', TO, '--out', out];
  const page = (n: number, status = 'not_memorized') => ({
    pageNumber: n,
    status,
    dateMemorized: null,
    lastRevisedAt: null,
    weaknessRating: 4,
    totalRevisionCount: 0,
    skipCount: 0,
    updatedAt: at,
  });
  const ids = async (db: Firestore, col: string) => (await db.collection(col).listDocuments()).map((d) => d.id).sort();

  beforeAll(async () => {
    out = fs.mkdtempSync(path.join(os.tmpdir(), 'port-account-'));
    const stamp = Date.now();
    from = initializeApp({ projectId: FROM, storageBucket: `${FROM}.firebasestorage.app` }, `from-${stamp}`);
    to = initializeApp({ projectId: TO, storageBucket: `${TO}.firebasestorage.app` }, `to-${stamp}`);
    src = getFirestore(from);
    dst = getFirestore(to);
    D = `dev${stamp}`;
    P = `prod${stamp}`;
    await getAuth(from).createUser({ uid: D, email: EMAIL });
    await getAuth(to).createUser({ uid: P, email: EMAIL, displayName: 'Store name' });
    await getAuth(to).createUser({ uid: `other${stamp}`, email: 'someone-else@example.com' });

    // Revisely Dev: a week of use.
    await src.doc(`users/${D}`).set({
      uid: D,
      email: EMAIL,
      displayName: 'Dev name',
      photoURL: `https://firebasestorage.googleapis.com/v0/b/${FROM}.firebasestorage.app/o/users%2F${D}%2Fprofile%2Fp.jpg`,
      createdAt: devCreated,
      updatedAt: at,
      dataResetAt: devCreated,
      previewTester: true,
      reciter: 'khedr:murattal',
      accent: 'crimson',
      theme: 'system',
      dailyPageCapacity: 10,
      smartTrackingEnabled: false,
      hasSeenSmartTrackingPreview: true,
      onboardingComplete: true,
      streak: 0,
      totalMemorizedPages: 0,
      totalLearningPages: 0,
      carryOver: { day: '2026-12-15', pages: [584, 585], skip: 9, from: { 584: '2026-12-14', 585: '2026-12-14' } },
      memorizing: { goal: { kind: 'minutes', n: 20 }, rest: [], hidden: false, pausedOn: null, past: [] },
      countTime: true,
    });
    for (let s = 1; s <= 604; s += 450) {
      const b = src.batch();
      for (let n = s; n < Math.min(605, s + 450); n++)
        b.set(src.doc(`users/${D}/pages/${n}`), page(n, n >= 500 ? 'memorized' : 'not_memorized'));
      await b.commit();
    }
    for (const day of ['2026-12-14', '2026-12-15']) {
      await src
        .doc(`users/${D}/sessions/${day}`)
        .set({
          id: day,
          date: day,
          state: 'completed',
          assignedPages: [585],
          carriedPages: [584],
          createdAt: at,
          updatedAt: at,
        });
    }
    await src
      .doc(`users/${D}/revisions/2026-12-15-ahead-2026-12-14`)
      .set({ id: '2026-12-15-ahead-2026-12-14', uid: D, day: '2026-12-15', countsFor: '2026-12-14', pages: [585] });
    await src
      .doc(`users/${D}/revoChats/c1`)
      .set({ uid: D, title: 'Today', ref: src.doc(`users/${D}/sessions/2026-12-15`) });
    await src.doc(`users/${D}/revoChats/c1/messages/m1`).set({ uid: D, role: 'user', text: 'hi' });
    await src.doc(`users/${D}/journal/2026-12-01/entries/e1`).set({ uid: D, text: 'a note' });
    await src
      .doc(`users/${D}/recordings/rec1`)
      .set({ kind: 'revision', day: '2026-12-15', createdAt: at, updatedAt: at });
    await src.doc(`users/${D}/recordings/rec0`).set({ deletedAt: at });
    await src
      .doc(`users/${D}/reciteTakes/t1`)
      .set({
        v: 1,
        kind: 'take',
        day: '2026-12-13',
        recordingId: 'rec0',
        ranOn: 'phone',
        createdAt: 1,
        rev: 1,
        deleted: false,
        updatedAt: at,
      });
    await src.doc(`users/${D}/stats/usage`).set({ appSeconds: 999, updatedAt: at });
    await src.doc(`coachSettings/${D}`).set({ revoOn: true, tafsirBooks: ['ibn-kathir'], updatedAt: at });
    await src.doc(`entitlements/${D}`).set({ premium: { active: true } });
    await getStorage(from)
      .bucket()
      .file(`recordings/${D}/rec1-0.m4a`)
      .save(audio, {
        contentType: 'audio/mp4',
        metadata: { metadata: { firebaseStorageDownloadTokens: 'dev-token' } },
      });

    // Production: the store app, a little used, with a day that clashes.
    await dst.doc(`users/${P}`).set({
      uid: P,
      email: EMAIL,
      displayName: 'Store name',
      photoURL: 'https://lh3.googleusercontent.com/a/x',
      createdAt: created,
      updatedAt: at,
      dataResetAt: created,
      accent: 'jade',
      theme: 'system',
      dailyPageCapacity: 5,
      smartTrackingEnabled: false,
      hasSeenSmartTrackingPreview: false,
      onboardingComplete: true,
      streak: 0,
      totalMemorizedPages: 0,
      totalLearningPages: 0,
    });
    for (let s = 1; s <= 604; s += 450) {
      const b = dst.batch();
      for (let n = s; n < Math.min(605, s + 450); n++)
        b.set(dst.doc(`users/${P}/pages/${n}`), page(n, n >= 503 ? 'memorized' : 'not_memorized'));
      await b.commit();
    }
    for (const day of ['2026-11-09', '2026-12-14']) {
      await dst
        .doc(`users/${P}/sessions/${day}`)
        .set({ id: day, date: day, state: 'completed', assignedPages: [600], createdAt: created, updatedAt: created });
    }
    await dst
      .doc(`users/${P}/recordings/rStore`)
      .set({ kind: 'revision', day: '2026-11-09', createdAt: created, updatedAt: created });
    await dst.doc(`users/${P}/stats/usage`).set({ appSeconds: 5, updatedAt: created });
    await dst.doc(`coachSettings/${P}`).set({ revoOn: false, updatedAt: created });
    await dst.doc(`entitlements/${P}`).set({ premium: null });
    await dst.doc(`users/other${stamp}/sessions/2026-12-15`).set({ id: '2026-12-15', date: '2026-12-15' });
    await getStorage(to).bucket().file(`recordings/${P}/rStore-0.m4a`).save(oldAudio, { contentType: 'audio/mp4' });
  }, 120_000);

  afterAll(async () => {
    await deleteApp(from);
    await deleteApp(to);
    fs.rmSync(out, { recursive: true, force: true });
  });

  it('a dry run reads both and changes nothing', async () => {
    const said = script('port-account.js', portArgs());
    expect(said).toContain(`From: ${FROM} ${D}`);
    expect(said).toContain(`To:   ${TO} ${P}`);
    expect(said).toContain('Copies: ');
    expect(said).toContain('sessions 2');
    expect(said).toContain('Mapped: reciter');
    expect(said).toContain('Not copied (the target keeps its own): stats 1');
    expect(said).toContain('Dry run');
    expect(await ids(dst, `users/${P}/sessions`)).toEqual(['2026-11-09', '2026-12-14']);
    expect((await dst.doc(`users/${P}`).get()).data()?.accent).toBe('jade');
    expect(fs.readdirSync(out)).toEqual([]);
  }, 120_000);

  it('refuses to write without both uids', () => {
    expect(() => script('port-account.js', [...portArgs(), '--yes'])).toThrow(/--yes needs --from-uid and --to-uid/);
    expect(() => script('port-account.js', [...portArgs(), '--yes', '--from-uid', D, '--to-uid', 'someone'])).toThrow(
      /--yes needs/,
    );
    expect(fs.readdirSync(out)).toEqual([]);
  });

  it('copies the account, keeps the target’s identity, backs both up, and checks it', async () => {
    const said = script('port-account.js', [...portArgs(), '--yes', '--from-uid', D, '--to-uid', P]);
    expect(said).toContain('✓ Copied and checked');

    const user = (await dst.doc(`users/${P}`).get()).data()!;
    expect(user.uid).toBe(P);
    expect(user.email).toBe(EMAIL);
    expect(user.displayName).toBe('Store name');
    expect(user.photoURL).toBe('https://lh3.googleusercontent.com/a/x');
    expect(user.createdAt.isEqual(created)).toBe(true);
    expect(user.previewTester).toBeUndefined();
    expect(user.reciter).toBeUndefined();
    expect(user.accent).toBe('crimson');
    expect(user.dailyPageCapacity).toBe(10);
    expect(user.memorizing.goal).toEqual({ kind: 'minutes', n: 20 });
    expect(user.carryOver.pages).toEqual([584, 585]);
    expect(user.dataResetAt.toMillis()).toBeGreaterThan(at.toMillis());

    expect(await ids(dst, `users/${P}/sessions`)).toEqual(['2026-12-14', '2026-12-15']);
    expect((await dst.doc(`users/${P}/sessions/2026-12-14`).get()).data()?.carriedPages).toEqual([584]);
    expect((await dst.doc(`users/${P}/pages/500`).get()).data()?.status).toBe('memorized');
    expect((await dst.doc(`users/${P}/revisions/2026-12-15-ahead-2026-12-14`).get()).data()?.uid).toBe(P);
    expect((await dst.doc(`users/${P}/revoChats/c1`).get()).data()?.ref.path).toBe(`users/${P}/sessions/2026-12-15`);
    expect((await dst.doc(`users/${P}/revoChats/c1/messages/m1`).get()).data()?.uid).toBe(P);
    expect((await dst.doc(`users/${P}/journal/2026-12-01/entries/e1`).get()).data()?.uid).toBe(P);
    expect((await dst.doc(`users/${P}/reciteTakes/t1`).get()).data()?.ranOn).toBe('phone');
    expect((await dst.doc(`users/${P}/recordings/rec1`).get()).data()?.kind).toBe('revision');
    expect((await dst.doc(`users/${P}/recordings/rec0`).get()).data()).toEqual({ deletedAt: at });
    expect(Object.keys((await dst.doc(`users/${P}/recordings/rStore`).get()).data()!)).toEqual(['deletedAt']);
    expect((await dst.doc(`users/${P}/stats/usage`).get()).data()?.appSeconds).toBe(5);
    expect((await dst.doc(`coachSettings/${P}`).get()).data()).toMatchObject({
      revoOn: false,
      tafsirBooks: ['ibn-kathir'],
    });
    expect((await dst.doc(`entitlements/${P}`).get()).data()).toEqual({ premium: null });

    const bucket = getStorage(to).bucket();
    const [files] = await bucket.getFiles({ prefix: `recordings/${P}/` });
    expect(files.map((f) => f.name)).toEqual([`recordings/${P}/rec1-0.m4a`]);
    expect((await bucket.file(`recordings/${P}/rec1-0.m4a`).download())[0].equals(audio)).toBe(true);
    expect(
      (await bucket.file(`recordings/${P}/rec1-0.m4a`).getMetadata())[0].metadata?.firebaseStorageDownloadTokens,
    ).not.toBe('dev-token');

    // The source and everyone else: as they were.
    expect(await ids(src, `users/${D}/sessions`)).toEqual(['2026-12-14', '2026-12-15']);
    expect((await src.doc(`users/${D}`).get()).data()?.previewTester).toBe(true);
    expect((await getStorage(from).bucket().file(`recordings/${D}/rec1-0.m4a`).exists())[0]).toBe(true);
    expect((await dst.collection(`users/other${P.slice(4)}/sessions`).get()).size).toBe(1);

    // Both backed up; the target's says how to undo.
    const dirs = fs.readdirSync(out).sort();
    expect(dirs).toHaveLength(2);
    const targetDir = path.join(
      out,
      dirs.find((d) => d.startsWith(P))!,
    );
    const portNote = JSON.parse(fs.readFileSync(path.join(targetDir, 'port.json'), 'utf8'));
    expect(portNote).toMatchObject({ from: { project: FROM, uid: D }, to: { project: TO, uid: P } });
    expect(portNote.undo).toContain('--exact');
  }, 180_000);

  it('the store app’s own writes are taken after the copy (firestore.rules)', async () => {
    expect(await appWrites(P, `users/${P}`, { dailyPageCapacity: { integerValue: '12' } })).toBe(200);
    expect(await appWrites(P, `users/${P}/pages/500`, { weaknessRating: { integerValue: '3' } })).toBe(200);
    // Another account can't.
    expect(await appWrites(D, `users/${P}`, { dailyPageCapacity: { integerValue: '12' } })).toBe(403);
  });

  it('restore-account.js --exact puts the target back as it was', async () => {
    const targetDir = path.join(
      out,
      fs.readdirSync(out).find((d) => d.startsWith(P))!,
    );
    script('restore-account.js', [targetDir, '--exact', '--yes'], { GCLOUD_PROJECT: TO });

    const user = (await dst.doc(`users/${P}`).get()).data()!;
    expect(user.accent).toBe('jade');
    expect(user.dailyPageCapacity).toBe(5);
    expect(user.memorizing).toBeUndefined();
    expect(await ids(dst, `users/${P}/sessions`)).toEqual(['2026-11-09', '2026-12-14']);
    expect((await dst.doc(`users/${P}/sessions/2026-12-14`).get()).data()?.carriedPages).toBeUndefined();
    expect((await dst.doc(`users/${P}/pages/500`).get()).data()?.status).toBe('not_memorized');
    expect((await dst.doc(`users/${P}/revisions/2026-12-15-ahead-2026-12-14`).get()).exists).toBe(false);
    expect((await dst.doc(`users/${P}/revoChats/c1/messages/m1`).get()).exists).toBe(false);
    expect((await dst.doc(`users/${P}/journal/2026-12-01/entries/e1`).get()).exists).toBe(false);
    expect((await dst.doc(`users/${P}/reciteTakes/t1`).get()).exists).toBe(false);
    expect((await dst.doc(`users/${P}/recordings/rStore`).get()).data()?.kind).toBe('revision');
    expect(Object.keys((await dst.doc(`users/${P}/recordings/rec1`).get()).data()!)).toEqual(['deletedAt']);

    const bucket = getStorage(to).bucket();
    const [files] = await bucket.getFiles({ prefix: `recordings/${P}/` });
    expect(files.map((f) => f.name)).toEqual([`recordings/${P}/rStore-0.m4a`]);
    expect((await bucket.file(`recordings/${P}/rStore-0.m4a`).download())[0].equals(oldAudio)).toBe(true);
  }, 120_000);
});
