import {
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { getTestEnv, cleanupTestEnv } from './setup';

const ALICE = 'alice';
const BOB = 'bob';

function validUser(uid: string) {
  return {
    uid,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    dailyPageCapacity: 20,
    smartTrackingEnabled: false,
    hasSeenSmartTrackingPreview: false,
    dangerThresholdDays: 10,
    revisionMode: 'weighted',
    theme: 'dark',
    streak: 0,
    totalMemorizedPages: 0,
    totalLearningPages: 0,
  };
}

describe('users/{userId}', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await getTestEnv();
  });

  afterEach(async () => {
    await env.clearFirestore();
  });

  afterAll(async () => {
    await cleanupTestEnv();
  });

  describe('read', () => {
    it('owner can read their user doc', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), `users/${ALICE}`), validUser(ALICE));
      });

      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(getDoc(doc(alice, `users/${ALICE}`)));
    });

    it('another user cannot read someone else’s user doc', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), `users/${ALICE}`), validUser(ALICE));
      });

      const bob = env.authenticatedContext(BOB).firestore();
      await assertFails(getDoc(doc(bob, `users/${ALICE}`)));
    });

    it('unauthenticated requests cannot read user docs', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), `users/${ALICE}`), validUser(ALICE));
      });

      const anon = env.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(anon, `users/${ALICE}`)));
    });
  });

  describe('create', () => {
    it('owner can create a valid user doc', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(setDoc(doc(alice, `users/${ALICE}`), validUser(ALICE)));
    });

    it('rejects creates where document uid does not match the auth uid', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(setDoc(doc(alice, `users/${ALICE}`), validUser(BOB)));
    });

    it('rejects a create that makes the account a preview tester (admin only)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(setDoc(doc(alice, `users/${ALICE}`), { ...validUser(ALICE), previewTester: true }));
    });

    it('rejects creates where dailyPageCapacity is out of range', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      const bad = { ...validUser(ALICE), dailyPageCapacity: 999 };
      await assertFails(setDoc(doc(alice, `users/${ALICE}`), bad));
    });

    it('rejects creates missing required fields', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      const { smartTrackingEnabled, ...incomplete } = validUser(ALICE);
      void smartTrackingEnabled;
      await assertFails(setDoc(doc(alice, `users/${ALICE}`), incomplete));
    });

    it('rejects creates by another user against my path', async () => {
      const bob = env.authenticatedContext(BOB).firestore();
      await assertFails(setDoc(doc(bob, `users/${ALICE}`), validUser(ALICE)));
    });
  });

  describe('update', () => {
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), `users/${ALICE}`), validUser(ALICE));
      });
    });

    it('owner can update an allowlisted field (theme)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { theme: 'light' }));
    });

    it('rejects making oneself a preview tester, or removing it (admin only)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { previewTester: true } as any));
      await env.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), `users/${ALICE}`), { previewTester: true });
      });
      // A tester's other writes still work; the flag itself can't change.
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { theme: 'light' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { previewTester: false } as any));
    });

    it('rejects writes to non-allowlisted fields (e.g., isAdmin injection)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { isAdmin: true } as any));
    });

    it('rejects negative streak', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { streak: -1 }));
    });

    it('rejects totalMemorizedPages above 604', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(
        updateDoc(doc(alice, `users/${ALICE}`), { totalMemorizedPages: 605 }),
      );
    });

    it('owner can set the carry-over mode and today’s carried pages', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(
        updateDoc(doc(alice, `users/${ALICE}`), {
          carryOverMode: 'shift',
          carryOver: { day: '2026-10-17', pages: [21, 22], skip: 2 },
          scheduleShiftPages: 2,
        }),
      );
    });

    it('owner can mark a carry-over from Insights (source insights)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(
        updateDoc(doc(alice, `users/${ALICE}`), { carryOver: { day: '2026-10-17', pages: [548], skip: 0, source: 'insights' } }),
      );
    });

    it('a carry-over with any other source is refused', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(
        updateDoc(doc(alice, `users/${ALICE}`), { carryOver: { day: '2026-10-17', pages: [548], skip: 0, source: 'friend' } }),
      );
    });

    it('owner can carry a catch-up with each page’s source day (SESS-7)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(
        updateDoc(doc(alice, `users/${ALICE}`), { carryOver: { day: '2026-10-17', pages: [548], skip: 0, from: { '548': '2026-10-16' } } }),
      );
    });

    it('a carry-over source map that is not a map is refused', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(
        updateDoc(doc(alice, `users/${ALICE}`), { carryOver: { day: '2026-10-17', pages: [548], skip: 0, from: 'nope' } }),
      );
    });

    it('owner can hold the next day’s pages beside today’s carry (carryOver.next)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(
        updateDoc(doc(alice, `users/${ALICE}`), {
          carryOver: {
            day: '2026-10-17',
            pages: [585, 586],
            skip: 2,
            from: { '585': '2026-10-16' },
            next: { day: '2026-10-18', pages: [600, 601], source: 'insights' },
          },
        }),
      );
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { carryOver: { day: '2026-10-17', pages: [1], next: null } }));
    });

    it('a carry-over next with other keys, another source or pages that are not a list is refused', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      const next = (n: unknown) => updateDoc(doc(alice, `users/${ALICE}`), { carryOver: { day: '2026-10-17', pages: [1], next: n } });
      await assertFails(next({ day: '2026-10-18', pages: [1], skip: 3 }));
      await assertFails(next({ day: '2026-10-18', pages: [1], source: 'friend' }));
      await assertFails(next({ day: '2026-10-18', pages: 'nope' }));
      await assertFails(next({ day: 18, pages: [1] }));
      await assertFails(next('2026-10-18'));
    });

    it('owner can choose a reciter', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { reciter: 'minshawi:mujawwad' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { reciter: 'x'.repeat(61) }));
    });

    it('owner can choose a translation', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { translationId: 'en.sahih' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { translationId: 7 } as any));
    });

    it('owner can clear carryOver', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { carryOver: null }));
    });

    it('rejects a negative schedule shift', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { scheduleShiftPages: -1 }));
    });

    it('owner can choose an accent', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      for (const accent of ['indigo', 'crimson', 'jade']) {
        await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { accent }));
      }
    });

    it('rejects an unknown accent', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { accent: 'teal' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { accent: 3 }));
    });

    it('owner can mark a "What\'s new" release seen, with onboarding in the same write', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { whatsNewSeen: '2026-11' }));
      await assertSucceeds(
        updateDoc(doc(alice, `users/${ALICE}`), { onboardingComplete: true, whatsNewSeen: '2026-11' }),
      );
    });

    it('rejects a "What\'s new" mark that is not a short release id', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { whatsNewSeen: 3 } as any));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { whatsNewSeen: '' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { whatsNewSeen: 'x'.repeat(21) }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { whatsNewSeen: 'Nov 2026' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { whatsNewSeen: true } as any));
    });

    it('[PATH-1] owner can set the path setup chose (beginner, hafiz) and clear it, with onboarding in the same write', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { path: 'beginner', onboardingComplete: true }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { path: 'hafiz' }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { path: null }));
    });

    it('[BEGIN-10] [BEGIN-11] owner can turn a beginner\'s Home on or off, keep that it switched, and give it back to the path (null)', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: 'off' }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: 'on' }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: 'switched' }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: null }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { path: 'beginner', beginnerHome: null, onboardingComplete: true }));
    });

    it('[BEGIN-11] rejects a beginner\'s Home that is none of those', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: true } as any));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: 'done' } as any));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: 0 } as any));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { beginnerHome: { on: true } } as any));
    });

    it('[PATH-1] rejects a path that is not one of the paths', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: 'middle' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: '' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: 3 } as any));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: { beginner: true } } as any));
    });

    it('rejects an unknown carry-over mode', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { carryOverMode: 'double' }));
    });

    it('rejects extra keys in carryOver', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(
        updateDoc(doc(alice, `users/${ALICE}`), {
          carryOver: { day: '2026-10-17', pages: [1], isAdmin: true },
        } as any),
      );
    });

    it('rejects updates by a different user', async () => {
      const bob = env.authenticatedContext(BOB).firestore();
      await assertFails(updateDoc(doc(bob, `users/${ALICE}`), { theme: 'light' }));
    });
  });

  describe('delete', () => {
    it('owner cannot delete their account doc', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), `users/${ALICE}`), validUser(ALICE));
      });
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails((await import('firebase/firestore')).deleteDoc(doc(alice, `users/${ALICE}`)));
    });
  });
});
