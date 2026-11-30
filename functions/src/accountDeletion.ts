/**
 * Account deletion (deleteUserAccount, BEHAVIOUR.md ACCOUNT-1; Apple's guideline 5.1.1(v)).
 *
 * Under users/{uid} nothing is named: whatever collections are there are listed and deleted, with everything in them, at any
 * depth and under documents that exist only as parents (a day of the log with notes and no document). The collections used to
 * be named one by one, and three were never added: what someone revised, memorized and read each day stayed (Nov 30 2026).
 *
 * Outside users/{uid} there is nothing to list by, so every top-level collection is in one of the three lists below
 * (accountDeletion.test.ts fails on one that isn't).
 *
 * The order makes a deletion that stopped part-way safe to ask for again:
 *   1. the account's files: if this fails nothing else is gone
 *   2. every collection under users/{uid}
 *   3. what is kept by account elsewhere
 *   4. users/{uid} again: what a phone was still sending meanwhile
 *   5. the document users/{uid}, only once nothing is left under it (the app takes an account without one for a new one)
 *   6. the sign-in, last: it is what lets the account ask again
 */
import { DocumentReference, FieldPath, Firestore, Query } from 'firebase-admin/firestore';
import { INVITES, REQUESTS } from './console/invites';
import { deleteRevoAnswers } from './revo/admin';
import { deleteSupportData } from './support/admin';

/** The account's folders in the default bucket: backed-up recordings, its picture, the takes it kept (RECITE-26). */
export const FILES = ['recordings', 'users', 'recite-tests'] as const;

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
];

/** Top-level collections that hold something by account and are left alone, and why. */
export const KEPT: Record<string, string> = {
  feedback: 'what someone wrote to us: Majd decides',
  adminResets: 'how often a tester reset their data: Majd decides',
  consoleAudit: 'who did what in the staff console: Majd decides',
  reciteLabelClips: 'the labels a labeller gave a clip, under their account id: Majd decides',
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
}

/** Deletes the account and everything it has on the server. Throws where it stops; asked again, it goes on from there. */
export async function deleteAccount({ db, bucket, deleteSignIn }: AccountStores, uid: string): Promise<void> {
  // Paths and prefixes are made of it: an id that isn't one name could reach past the account.
  if (!uid || uid.includes('/')) throw new Error('Not an account id.');
  const user = db.doc(`users/${uid}`);

  // The slash keeps each prefix to this account (another's id may start with this one).
  for (const folder of FILES) await bucket.deleteFiles({ prefix: `${folder}/${uid}/` });
  await deleteUnder(db, user);
  await deleteElsewhere(db, uid);
  await deleteUnder(db, user);
  await user.delete();
  await deleteSignIn(uid);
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
  const batch = db.batch();
  for (const name of ['coachSettings', 'revoUsage', 'recitePackLimits', REQUESTS]) batch.delete(db.doc(`${name}/${uid}`));
  await batch.commit();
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
