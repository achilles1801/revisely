/**
 * Account deletion (accountDeletion.ts, BEHAVIOUR.md ACCOUNT-1) against the Firestore emulator: the order, and what a
 * deletion that stopped part-way leaves. The scenario (tests/scenarios, deleteAccount) goes through the app and the deployed
 * function. Skipped unless the emulators run:
 *   cd functions && bash ../scripts/emulators.sh exec auth,firestore demo-revisely 'npx jest --runInBand "\.emulator\.test"'
 */
import { deleteApp, initializeApp, App } from 'firebase-admin/app';
import { FieldValue, Firestore, getFirestore } from 'firebase-admin/firestore';
import { AccountStores, FILES, deleteAccount } from '../accountDeletion';
import { documentsUnder } from '../testerResetAdmin';

const ON = !!process.env.FIRESTORE_EMULATOR_HOST;
const run = ON ? describe : describe.skip;

run('[ACCOUNT-1] account deletion', () => {
  let app: App;
  let db: Firestore;
  let n = 0;
  let uid: string;
  /** What was done, in order: each folder of files, each collection, each document, the sign-in. */
  let done: string[];

  beforeAll(() => {
    app = initializeApp({ projectId: 'demo-revisely' }, `delete-${Date.now()}`);
    db = getFirestore(app);
  });
  afterAll(() => deleteApp(app));

  const under = async (id = uid) => (await documentsUnder(db, db.doc(`users/${id}`))).docs.map((d) => d.path.split('/').slice(2).join('/')).sort();
  const exists = async (path: string) => (await db.doc(path).get()).exists;
  const NAMED = ['a/b/c/d', 'journal/2026-11-02/entries/n1', 'pages/1', 'reads/r1'];

  beforeEach(async () => {
    uid = `delete-${Date.now()}-${n++}`;
    done = [];
    await db.doc(`users/${uid}`).set({ name: 'x' });
    for (const path of NAMED) await db.doc(`users/${uid}/${path}`).set({ uid });
    await db.doc(`entitlements/${uid}`).set({ premium: null });
  });

  /** The real stores, with what they do noted; `fail` stops at a step, as a lost connection would. */
  function stores(fail: (step: string) => boolean = () => false, signIn: () => void = () => undefined): AccountStores {
    const step = (name: string) => {
      if (fail(name)) throw new Error(`stopped at ${name}`);
      done.push(name);
    };
    const noted = new Proxy(db, {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key === 'recursiveDelete') {
          return async (ref: { path: string }, writer: never) => {
            step(`collection ${ref.path.split('/').pop()}`);
            return target.recursiveDelete(ref as never, writer);
          };
        }
        if (key === 'doc') {
          return (path: string) => {
            const ref = target.doc(path);
            if (path !== `users/${uid}`) return ref;
            const remove = ref.delete.bind(ref);
            ref.delete = async () => {
              step('the account’s document');
              return remove();
            };
            return ref;
          };
        }
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    return {
      db: noted,
      bucket: { deleteFiles: async ({ prefix }) => step(`files ${prefix}`) },
      deleteSignIn: async () => {
        step('the sign-in');
        signIn();
      },
    };
  }

  it('the files first, then every collection, the account’s own document once nothing is under it, and the sign-in last', async () => {
    await deleteAccount(stores(), uid);
    expect(done).toEqual([
      ...FILES.map((f) => `files ${f}/${uid}/`),
      'collection a',
      'collection journal',
      'collection pages',
      'collection reads',
      'the account’s document',
      'the sign-in',
    ]);
    expect(await under()).toEqual([]);
    expect(await exists(`users/${uid}`)).toBe(false);
    expect(await exists(`entitlements/${uid}`)).toBe(false);
  });

  it('each step is said as it starts, with the time since the start, so one cut off at the limit says where it was', async () => {
    const times: number[] = [];
    await deleteAccount(
      {
        ...stores(),
        onStep: (step, ms) => {
          done.push(`step: ${step}`);
          times.push(ms);
        },
      },
      uid,
    );
    expect(done).toEqual([
      'step: files',
      ...FILES.map((f) => `files ${f}/${uid}/`),
      'step: under the account',
      'collection a',
      'collection journal',
      'collection pages',
      'collection reads',
      'step: elsewhere',
      'step: under the account again',
      'step: the account document',
      'the account’s document',
      'step: the sign-in',
      'the sign-in',
      'step: done',
    ]);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBeGreaterThanOrEqual(0);
  });

  it('files that can’t be deleted: nothing else is gone', async () => {
    await expect(deleteAccount(stores((s) => s.startsWith('files recite-tests')), uid)).rejects.toThrow('stopped');
    expect(await under()).toEqual(NAMED);
    expect(await exists(`users/${uid}`)).toBe(true);
    expect(await exists(`entitlements/${uid}`)).toBe(true);
  });

  it.each(['collection a', 'collection journal', 'collection reads', 'the account’s document', 'the sign-in'])(
    'stopped at %s: the sign-in is still there to ask again, the account’s document too while anything is under it, and asking again finishes',
    async (where) => {
      let signedIn = true;
      const gone = () => (signedIn = false);
      await expect(deleteAccount(stores((s) => s === where, gone), uid)).rejects.toThrow('stopped');
      expect(signedIn).toBe(true);
      if ((await under()).length > 0) expect(await exists(`users/${uid}`)).toBe(true);

      await deleteAccount(stores(undefined, gone), uid);
      expect(await under()).toEqual([]);
      expect(await exists(`users/${uid}`)).toBe(false);
      expect(await exists(`entitlements/${uid}`)).toBe(false);
      expect(signedIn).toBe(false);
    },
  );

  it('what a phone was still sending while it ran goes too', async () => {
    const s = stores();
    // Written once the collections are gone: a session the phone's outbox still held.
    const real = s.db.recursiveDelete.bind(s.db);
    let sent = false;
    const late = new Proxy(s.db, {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key === 'recursiveDelete') {
          return async (ref: never, writer: never) => {
            await real(ref, writer);
            if (!sent && (await under()).length === 0) {
              sent = true;
              await db.doc(`users/${uid}/sessions/2026-11-30`).set({ uid });
            }
          };
        }
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    await deleteAccount({ ...s, db: late }, uid);
    expect(sent).toBe(true);
    expect(await under()).toEqual([]);
  });

  it('more than one query’s worth under a name nobody chose, and other accounts whose ids start with this one’s', async () => {
    const writer = db.bulkWriter({ throttling: false });
    for (let i = 0; i < 6_200; i++) void writer.set(db.doc(`users/${uid}/many/${i}`), { i });
    await writer.close();
    const others = [`${uid}0`, `${uid}_1`];
    for (const id of others) {
      for (const path of NAMED) await db.doc(`users/${id}/${path}`).set({ uid: id });
      await db.doc(`reciteLimits/${id}_2026113009`).set({ n: 1 });
      await db.doc(`consoleRequests/${id}`).set({ uid: id });
    }
    await db.doc(`reciteLimits/${uid}_2026113009`).set({ n: 1 });
    await db.doc(`consoleRequests/${uid}`).set({ uid });

    await deleteAccount(stores(), uid);
    expect(await under()).toEqual([]);
    expect(await exists(`reciteLimits/${uid}_2026113009`)).toBe(false);
    expect(await exists(`consoleRequests/${uid}`)).toBe(false);
    for (const id of others) {
      expect(await under(id)).toEqual(NAMED);
      expect(await exists(`reciteLimits/${id}_2026113009`)).toBe(true);
      expect(await exists(`consoleRequests/${id}`)).toBe(true);
    }
  }, 60_000);

  const labels = async (clip: string) => (await db.collection(`reciteLabelClips/${clip}/labels`).get()).docs;
  /** A message to us, and a clip two volunteers labelled and one was sent to: everything of it that could say who. */
  async function wrote(id: string) {
    const other = `${id}-other`;
    for (const k of [1, 2]) await db.doc(`feedback/${id}-${k}`).set({ uid: id, email: 'a@example.com', displayName: 'A', message: `words ${k}`, appVersion: '1.0.5' });
    await db.doc(`reciteLabelClips/both-${id}`).set({ order: 1, status: 'done', labelledBy: [other, id], queue: [], labelledAt: 5 });
    for (const by of [other, id]) await db.doc(`reciteLabelClips/both-${id}/labels/${by}`).set({ by: { uid: by, email: `${by}@example.com`, role: 'labeller' }, at: 5, answers: 3, words: { 2: 'yes' }, n: 2 });
    await db.doc(`reciteLabelClips/sent-${id}`).set({ order: 2, status: 'open', labelledBy: [], queue: [id, other] });
    return other;
  }

  it('what they wrote to us and what they labelled stay, word for word, with nothing of who it was', async () => {
    const other = await wrote(uid);
    await db.doc(`adminResets/${uid}`).set({ at: 1 });
    await deleteAccount(stores(), uid);
    for (const k of [1, 2]) expect((await db.doc(`feedback/${uid}-${k}`).get()).data()).toEqual({ uid: null, email: null, displayName: null, message: `words ${k}`, appVersion: '1.0.5' });
    const kept = await labels(`both-${uid}`);
    expect(kept).toHaveLength(2);
    const theirs = kept.find((d) => d.id !== other)!;
    expect(theirs.data()).toEqual({ by: { uid: theirs.id, email: null, role: null }, at: 5, answers: 3, words: { 2: 'yes' }, n: 2 });
    // The other volunteer's is as it was; the clip is still labelled by two.
    expect(kept.find((d) => d.id === other)!.get('by.email')).toBe(`${other}@example.com`);
    expect((await db.doc(`reciteLabelClips/both-${uid}`).get()).data()).toEqual({ order: 1, status: 'done', labelledBy: expect.arrayContaining([other, theirs.id]), queue: [], labelledAt: 5 });
    expect((await db.doc(`reciteLabelClips/both-${uid}`).get()).get('labelledBy')).toHaveLength(2);
    expect((await db.doc(`reciteLabelClips/sent-${uid}`).get()).data()).toEqual({ order: 2, status: 'open', labelledBy: [], queue: [other] });
    expect(await exists(`adminResets/${uid}`)).toBe(false);
    // Nothing anywhere still says who: each document of it, read whole.
    for (const name of ['feedback', 'reciteLabelClips']) for (const d of (await db.collection(name).get()).docs) if (d.id.endsWith(uid)) expect(JSON.stringify(d.data()).split(other).join('')).not.toContain(uid);
    for (const d of kept) expect(d.id === other || !JSON.stringify(d.data()).includes(uid)).toBe(true);
  });

  it('stopped before the sign-in and asked again: no label is kept twice and none is lost', async () => {
    await wrote(uid);
    await expect(deleteAccount(stores((s) => s === 'the sign-in'), uid)).rejects.toThrow('stopped');
    await deleteAccount(stores(), uid);
    expect(await labels(`both-${uid}`)).toHaveLength(2);
    expect((await db.doc(`reciteLabelClips/both-${uid}`).get()).get('labelledBy')).toHaveLength(2);
  });

  it('a volunteer who labels the same clip while it runs keeps their place in its list', async () => {
    const other = await wrote(uid);
    const clip = db.doc(`reciteLabelClips/both-${uid}`);
    const late: string[] = [];
    // Just before each batch is committed, after whatever it was made from was read.
    const meanwhile = new Proxy(db, {
      get(target, key) {
        const value = Reflect.get(target, key) as unknown;
        if (key !== 'batch') return typeof value === 'function' ? value.bind(target) : value;
        return () => {
          const batch = target.batch();
          const commit = batch.commit.bind(batch);
          batch.commit = async () => {
            if ((await clip.get()).get('labelledBy').includes(uid)) {
              late.push(`late-${late.length}`);
              await clip.update({ labelledBy: FieldValue.arrayUnion(late[late.length - 1]) });
            }
            return commit();
          };
          return batch;
        };
      },
    });
    await deleteAccount({ ...stores(), db: meanwhile }, uid);
    expect(late.length).toBeGreaterThan(0);
    const labelledBy = (await clip.get()).get('labelledBy') as string[];
    expect(labelledBy).toEqual(expect.arrayContaining([other, ...late]));
    expect(labelledBy).not.toContain(uid);
  });

  it('another account’s words and labels are untouched, its id starting with this one’s or not', async () => {
    const id = `${uid}0`;
    await wrote(id);
    await deleteAccount(stores(), uid);
    expect((await db.doc(`feedback/${id}-1`).get()).get('email')).toBe('a@example.com');
    expect((await labels(`both-${id}`)).map((d) => d.id).sort()).toEqual([id, `${id}-other`].sort());
    expect((await db.doc(`reciteLabelClips/sent-${id}`).get()).get('queue')).toEqual([id, `${id}-other`]);
  });

  it.each(['', 'a/b'])('an id that isn’t one name (“%s”) deletes nothing', async (id) => {
    await expect(deleteAccount(stores(), id)).rejects.toThrow('Not an account id');
    expect(done).toEqual([]);
    expect(await under()).toEqual(NAMED);
  });
});
