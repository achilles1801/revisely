import { assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { deleteObject, getBytes, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';
import { getTestEnv, cleanupTestEnv } from './setup';

// The marketing videos (Revisely Dev's console, admin/videos.html): one account's, by the marketingVideos claim. A
// console role opens nothing here, the owner's included, nor does signing in.

const FILE = 'marketing/town-one/v1/video.mp4';

describe('the marketing videos', () => {
  let env: RulesTestEnvironment;
  const his = () => env.authenticatedContext('reviewer', { marketingVideos: true });
  const others = () => [
    env.unauthenticatedContext(),
    env.authenticatedContext('someone'),
    env.authenticatedContext('owner', { role: 'owner', devSite: true }),
    env.authenticatedContext('admin', { role: 'admin' }),
    env.authenticatedContext('labeller', { role: 'labeller' }),
    env.authenticatedContext('odd', { marketingVideos: 'yes' }),
  ];

  beforeAll(async () => {
    env = await getTestEnv();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(ref(ctx.storage(), FILE), new Uint8Array([1, 2, 3]), { contentType: 'video/mp4' });
      await setDoc(doc(ctx.firestore(), 'marketingVideos/town-one'), { title: 'One', version: 1 });
      await setDoc(doc(ctx.firestore(), 'marketingReviews/town-one'), { verdict: 'like' });
    });
  });
  afterAll(async () => {
    await cleanupTestEnv();
  });

  it('a file opens for the claim alone, and nobody lists, writes or deletes one', async () => {
    await assertSucceeds(getBytes(ref(his().storage(), FILE)));
    await assertFails(listAll(ref(his().storage(), 'marketing/town-one')));
    await assertFails(uploadBytes(ref(his().storage(), FILE), new Uint8Array([9]), { contentType: 'video/mp4' }));
    await assertFails(deleteObject(ref(his().storage(), FILE)));
    for (const ctx of others()) {
      await assertFails(getBytes(ref(ctx.storage(), FILE)));
      await assertFails(getDownloadURL(ref(ctx.storage(), FILE)));
      await assertFails(listAll(ref(ctx.storage(), 'marketing')));
      await assertFails(uploadBytes(ref(ctx.storage(), 'marketing/x/v1/video.mp4'), new Uint8Array([9])));
    }
  });

  it('the list and the reviews open for the claim alone', async () => {
    await assertSucceeds(getDocs(collection(his().firestore(), 'marketingVideos')));
    await assertSucceeds(getDocs(collection(his().firestore(), 'marketingReviews')));
    for (const ctx of others()) {
      const db = ctx.firestore();
      await assertFails(getDoc(doc(db, 'marketingVideos/town-one')));
      await assertFails(getDocs(collection(db, 'marketingVideos')));
      await assertFails(getDoc(doc(db, 'marketingReviews/town-one')));
      await assertFails(getDocs(collection(db, 'marketingReviews')));
      await assertFails(setDoc(doc(db, 'marketingReviews/town-one'), { verdict: 'changes', updatedAt: serverTimestamp() }));
    }
  });

  it('he writes his review and never the video', async () => {
    const db = his().firestore();
    const review = doc(db, 'marketingReviews/town-one');
    const post = { id: 'a1', platform: 'instagram', date: '2027-01-01', link: '' };
    await assertSucceeds(setDoc(review, { verdict: 'changes', note: 'Slower.', version: 1, updatedAt: serverTimestamp() }, { merge: true }));
    await assertSucceeds(updateDoc(review, { posts: [post], updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(db, 'marketingReviews/ad-two'), { verdict: null, updatedAt: serverTimestamp() }));

    await assertFails(updateDoc(review, { verdict: 'love', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(review, { note: 'x'.repeat(4001), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(review, { posts: 'instagram', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(review, { title: 'Mine', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(review, { verdict: 'like', updatedAt: new Date(0) }));
    await assertFails(setDoc(doc(db, 'marketingReviews/Not An Id'), { verdict: 'like', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(review));
    await assertFails(updateDoc(doc(db, 'marketingVideos/town-one'), { title: 'Mine' }));
    await assertFails(setDoc(doc(db, 'marketingVideos/new'), { title: 'Mine' }));
  });
});
