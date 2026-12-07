/**
 * Account deletion (deleteUserAccount, BEHAVIOUR.md ACCOUNT-1; Apple's guideline 5.1.1(v)).
 *
 * Under users/{uid} nothing is named: whatever collections are there are listed and deleted, with everything in them, at any
 * depth and under documents that exist only as parents (a day of the log with notes and no document). The collections used to
 * be named one by one, and three were never added: what someone revised, memorized and read each day stayed (Nov 30 2026).
 *
 * Outside users/{uid} there is nothing to list by, so every top-level collection is in one of the four lists below
 * (accountDeletion.test.ts fails on one that isn't). What someone wrote to us, and what a volunteer labelled, is kept without
 * who it was (Majd, Nov 30 2026, of the five places: "Do each as you suggest: Chosen").
 *
 * The order makes a deletion that stopped part-way safe to ask for again:
 *   1. the account's files: if this fails nothing else is gone
 *   2. every collection under users/{uid}
 *   3. what is kept by account elsewhere
 *   4. users/{uid} again: what a phone was still sending meanwhile
 *   5. the document users/{uid}, only once nothing is left under it (the app takes an account without one for a new one)
 *   6. the sign-in, last: it is what lets the account ask again
 */
import { DocumentReference, FieldPath, FieldValue, Firestore, Query } from 'firebase-admin/firestore';
import { INVITES, REQUESTS } from './console/invites';
import { CLIPS, LABELS } from './console/labels';
import { deleteRevoAnswers } from './revo/admin';
import { deleteSupportData } from './support/admin';

/** The account's folders in the default bucket: backed-up recordings, its picture, the takes it kept (RECITE-26), a tester's resets' backups. */
export const FILES = ['recordings', 'users', 'recite-tests', 'backups/tester-resets'] as const;

/** Top-level collections that hold something by account, deleted with it. */
export const DELETED = [
  'coachAnswers',
  'coachUsage',
  'coachSettings',
  'revoAnswers',
  'revoUsage',
  'supportApplications',
  'supportCodes',
  'supportDecisions',
  'supportLimits',
  'entitlements',
  // How often it asked for Recite's pack, and how many takes it sent in an hour (the checker writes these, by account and hour).
  'recitePackLimits',
  'reciteLimits',
  // Its request for the staff console (name, email, photo), and an invite it used there. A pending invite stays: it is an
  // email's, not an account's, and whoever signs in with that email may still use it.
  REQUESTS,
  INVITES,
  // When a tester last reset their data.
  'adminResets',
];

/** Top-level collections that keep what was written, without who wrote it: their words to us, a volunteer's labels on clips. */
export const ANONYMOUS = ['feedback', CLIPS];

/** Top-level collections that hold something by account and are left alone, and why. */
export const KEPT: Record<string, string> = {
  consoleAudit: 'who did what in the staff console: the log is kept (Majd, Nov 30 2026)',
};

/** Top-level collections with nothing by account. */
export const NOT_BY_ACCOUNT = [
  'config',
  'coachLedger',
  'coachLedgerDay',
  'adminMetrics',
  'recitePacks',
  'recitePackKeys',
  'onDeviceBench',
  // The test emulator's own (emulator.ts), never deployed.
  'emulator',
];

export interface AccountStores {
  db: Firestore;
  bucket: { deleteFiles(query: { prefix: string }): Promise<unknown> };
  deleteSignIn: (uid: string) => Promise<unknown>;
  /**
   * Each step as it starts, and `done`, with the time since the start: a deletion cut off at the function's limit says which
   * step it was in. Twice in the scenarios' CI (Dec 1 and Dec 7 2026) one hung for its 60 s while the Firestore emulator
   * answered nobody, and nothing said where.
   */
  onStep?: (step: string, ms: number) => void;
}

/** Deletes the account and everything it has on the server. Throws where it stops; asked again, it goes on from there. */
export async function deleteAccount({ db, bucket, deleteSignIn, onStep }: AccountStores, uid: string): Promise<void> {
  // Paths and prefixes are made of it: an id that isn't one name could reach past the account.
  if (!uid || uid.includes('/')) throw new Error('Not an account id.');
  const user = db.doc(`users/${uid}`);
  const started = Date.now();
  const step = (name: string) => onStep?.(name, Date.now() - started);

  // The slash keeps each prefix to this account (another's id may start with this one).
  step('files');
  for (const folder of FILES) await bucket.deleteFiles({ prefix: `${folder}/${uid}/` });
  step('under the account');
  await deleteUnder(db, user);
  step('elsewhere');
  await deleteElsewhere(db, uid);
  step('under the account again');
  await deleteUnder(db, user);
  step('the account document');
  await user.delete();
  step('the sign-in');
  await deleteSignIn(uid);
  step('done');
}

/**
 * Every collection under a document, with everything in it. A collection at a time: recursiveDelete of the document itself
 * would delete the document along with the rest, not after it. Unthrottled: Firestore's BulkWriter starts at 500 a second,
 * 40 s for an account of 20,000 documents, and the app waits 30 (ACCOUNT-3).
 */
async function deleteUnder(db: Firestore, ref: DocumentReference): Promise<void> {
  const collections = await ref.listCollections();
  if (collections.length === 0) return;
  const writer = db.bulkWriter({ throttling: false });
  try {
    for (const collection of collections) await db.recursiveDelete(collection, writer);
  } finally {
    await writer.close();
  }
}

async function deleteElsewhere(db: Firestore, uid: string): Promise<void> {
  const of = (name: string, field = 'uid') => db.collection(name).where(field, '==', uid);
  await deleteFound(db, of('coachAnswers'));
  await deleteFound(db, of('coachUsage'));
  await deleteRevoAnswers(db, uid);
  await deleteSupportData(db, uid);
  // The checker's counts, reciteLimits/<uid>_<YYYYMMDDHH>: the ids from "<uid>_0" to "<uid>_9…" that end there (another id
  // could start with this one and "_").
  const hours = await db.collection('reciteLimits').where(FieldPath.documentId(), '>=', `${uid}_0`).where(FieldPath.documentId(), '<', `${uid}_:`).get();
  await deleteAll(db, hours.docs.map((d) => d.ref).filter((ref) => /^\d{10}$/.test(ref.id.slice(uid.length + 1))));
  await deleteFound(db, of(INVITES, 'usedBy'));
  await forgetWho(db, uid);
  const batch = db.batch();
  for (const name of ['coachSettings', 'revoUsage', 'recitePackLimits', REQUESTS, 'adminResets']) batch.delete(db.doc(`${name}/${uid}`));
  await batch.commit();
}

/**
 * ANONYMOUS's places, without who it was. Each is found by the account's id and no longer is once it's done, so a deletion that
 * stopped part-way goes on from there.
 */
async function forgetWho(db: Firestore, uid: string): Promise<void> {
  for (;;) {
    const mine = await db.collection('feedback').where('uid', '==', uid).limit(400).get();
    if (mine.empty) break;
    const batch = db.batch();
    for (const d of mine.docs) batch.update(d.ref, { uid: null, email: null, displayName: null });
    await batch.commit();
  }
  // A label is kept under its labeller's id, and the clip lists who has labelled it: both take an id that says nothing, a new one
  // for each clip. The clip stays labelled, by as many people.
  for (;;) {
    const clips = await db.collection(CLIPS).where('labelledBy', 'array-contains', uid).limit(100).get();
    if (clips.empty) break;
    const batch = db.batch();
    for (const clip of clips.docs) {
      const label = clip.ref.collection(LABELS).doc(uid);
      const was = await label.get();
      const nobody = clip.ref.collection(LABELS).doc();
      if (was.exists) {
        batch.set(nobody, { ...was.data(), by: { uid: nobody.id, email: null, role: null } });
        batch.delete(label);
      }
      // Never the list as it was read: a volunteer who labels the clip meanwhile keeps their place in it.
      batch.update(clip.ref, { labelledBy: FieldValue.arrayUnion(nobody.id), queue: FieldValue.arrayRemove(uid) });
      batch.update(clip.ref, { labelledBy: FieldValue.arrayRemove(uid) });
    }
    await batch.commit();
  }
  // Clips sent to them that they never labelled.
  for (;;) {
    const sent = await db.collection(CLIPS).where('queue', 'array-contains', uid).limit(400).get();
    if (sent.empty) break;
    const batch = db.batch();
    for (const clip of sent.docs) batch.update(clip.ref, { queue: FieldValue.arrayRemove(uid) });
    await batch.commit();
  }
}

/** Every document a query finds, 400 at a time. */
async function deleteFound(db: Firestore, query: Query): Promise<void> {
  for (;;) {
    const snap = await query.limit(400).get();
    if (snap.empty) return;
    await deleteAll(db, snap.docs.map((d) => d.ref));
  }
}

async function deleteAll(db: Firestore, refs: DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    for (const ref of refs.slice(i, i + 400)) batch.delete(ref);
    await batch.commit();
  }
}
