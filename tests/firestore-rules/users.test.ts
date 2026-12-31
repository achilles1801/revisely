import {
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteField, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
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

    it('a new account can go by the mushaf’s own juz boundaries from the start (SCHED-2), and only by a mark that is one', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      for (const bad of [true, null, {}, { by: 'surah' }, { by: 'mushaf', extra: 1 }]) {
        await assertFails(setDoc(doc(alice, `users/${ALICE}`), { ...validUser(ALICE), juzDays: bad }));
      }
      await assertSucceeds(setDoc(doc(alice, `users/${ALICE}`), { ...validUser(ALICE), juzDays: { by: 'mushaf' } }));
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

    it('[SET-9] owner can turn counting time on and off; anything but that is rejected', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { countTime: true }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { countTime: false, smartTrackingEnabled: true }));
      for (const bad of ['on', 1, null, { on: true }, [true]]) {
        await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { countTime: bad } as any));
      }
      const bob = env.authenticatedContext(BOB).firestore();
      await assertFails(updateDoc(doc(bob, `users/${ALICE}`), { countTime: true }));
    });

    it('[SEAL-1] owner keeps the surahs they pick (1–114, each once) and the juz shown sealed (1–30); nothing else', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      const all = Array.from({ length: 114 }, (_, i) => i + 1);
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { memorizingPicks: [24, 56, 31] }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { memorizingPicks: [] }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { memorizingPicks: all }));
      for (const bad of [[0], [115], [24, 24], [1.5], ['24'], 24, null, { a: 1 }, [...all, 1]]) {
        await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { memorizingPicks: bad } as any));
      }
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { sealsSeen: [17, 18, 29, 30] }));
      for (const bad of [[31], [0], [18, 18], 'x', null]) {
        await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { sealsSeen: bad } as any));
      }
      const bob = env.authenticatedContext(BOB).firestore();
      await assertFails(updateDoc(doc(bob, `users/${ALICE}`), { memorizingPicks: [24] }));
    });

    it('[SEAL-3] owner keeps the one surah they are memorizing (1–114), or none (null); nothing else', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      for (const ok of [17, 1, 114, null]) await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { activeSurah: ok }));
      // With his picks in the same change, as choosing a surah not yet picked writes them.
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { activeSurah: 18, memorizingPicks: [17, 18] }));
      for (const bad of [0, 115, 1.5, '17', [17], { s: 17 }, true]) {
        await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { activeSurah: bad } as any));
      }
      const bob = env.authenticatedContext(BOB).firestore();
      await assertFails(updateDoc(doc(bob, `users/${ALICE}`), { activeSurah: 17 }));
    });

    it('[SEAL-3] a full account (a goal, all 114 picked, 30 seals) still updates: its lists are checked when they change', async () => {
      // Every update checked both lists, written out 1 to 114, and a choice went over the rules' 1,000 expressions (Dec 4 2026).
      const all = Array.from({ length: 114 }, (_, i) => i + 1);
      const juz = Array.from({ length: 30 }, (_, i) => i + 1);
      const past = Array.from({ length: 60 }, (_, i) => ({ to: `2026-${String(1 + (i % 12)).padStart(2, '0')}-01`, rest: [5, 6], paused: false }));
      await env.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), `users/${ALICE}`), {
          memorizing: { goal: { kind: 'pages', n: 2 }, rest: [5], hidden: false, pausedOn: null, past },
          memorizingPicks: all,
          sealsSeen: juz,
          countTime: true,
        });
      });
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { activeSurah: 17 }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { theme: 'light' }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { activeSurah: null, memorizingPicks: all.slice(1) }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { sealsSeen: juz }));
      // The juz boundaries’ switch on it, the largest write there is of it: a whole carry-over, every page from another day.
      const pages = Array.from({ length: 604 }, (_, i) => i + 1);
      const carryOver = { day: '2027-01-14', pages, skip: 604, from: Object.fromEntries(pages.map((p) => [p, '2027-01-13'])), next: { day: '2027-01-15', pages, source: 'insights' } };
      const juzDays = { by: 'mushaf', since: '2027-01-14', before: { anchor: '2026-10-01T13:05:00.000Z', shift: 3 } };
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { juzDays, scheduleAnchorDate: '2026-12-25T13:05:00.000Z', scheduleShiftPages: 0, carryOver }));
      await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { juzDays: null, scheduleAnchorDate: juzDays.before.anchor, scheduleShiftPages: 3, carryOver: null }));
      // A list that changes is still checked.
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { memorizingPicks: [0] } as any));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { sealsSeen: [31] } as any));
    });

    describe('memorizing: the goal, the days off, a break, hidden', () => {
      const prefs = (over: Record<string, unknown> = {}) => ({ goal: { kind: 'pages', n: 0.5 }, rest: [5], hidden: false, pausedOn: null, past: [], ...over });
      const stretch = (i: number) => ({ to: `2026-${String(1 + (i % 12)).padStart(2, '0')}-01`, rest: [5, 6], paused: i % 2 === 1 });
      const write = (memorizing: unknown, uid = ALICE) =>
        updateDoc(doc(env.authenticatedContext(uid).firestore(), `users/${ALICE}`), { memorizing } as any);

      it('the owner sets it, with each kind of goal and any days off, and takes it away (null)', async () => {
        await assertSucceeds(write(prefs()));
        for (const goal of [{ kind: 'ayahs', n: 1 }, { kind: 'ayahs', n: 100 }, { kind: 'pages', n: 0.25 }, { kind: 'pages', n: 20 }, { kind: 'minutes', n: 1 }, { kind: 'minutes', n: 480 }])
          await assertSucceeds(write(prefs({ goal })));
        for (const rest of [[], [0], [0, 1, 2, 3, 4, 5]]) await assertSucceeds(write(prefs({ rest })));
        await assertSucceeds(write(prefs({ hidden: true, pausedOn: '2026-11-30' })));
        await assertSucceeds(write(null));
      });

      it('keeps what held before: none, a break that ended and days off since changed, up to sixty', async () => {
        for (const n of [1, 2, 60]) await assertSucceeds(write(prefs({ past: Array.from({ length: n }, (_, i) => stretch(i)) })));
        await assertSucceeds(write(prefs({ past: [] })));
      });

      it('a goal taken away (null) keeps what went with it, and is set again beside it', async () => {
        const kept = { rest: [5, 6], hidden: true, pausedOn: '2026-11-30', past: [stretch(0), stretch(1)] };
        await assertSucceeds(write(prefs(kept)));
        await assertSucceeds(write(prefs({ ...kept, goal: null })));
        await assertSucceeds(write(prefs({ ...kept, goal: { kind: 'ayahs', n: 3 } })));
        await assertSucceeds(write(prefs({ goal: null })));
        // What goes with a null goal is held to the same rules.
        await assertFails(write(prefs({ goal: null, rest: [7] })));
        await assertFails(write(prefs({ goal: null, past: 'none' })));
        await assertFails(write(prefs({ goal: null, isAdmin: true })));
      });

      it('rejects a sixty-first, and a past that isn’t a list', async () => {
        await assertFails(write(prefs({ past: Array.from({ length: 61 }, (_, i) => stretch(i)) })));
        for (const past of [null, 'none', 3, true, stretch(0), { 0: stretch(0) }]) await assertFails(write(prefs({ past })));
      });

      it('an account without it, or with it, writes its other fields as before (an older build)', async () => {
        const alice = env.authenticatedContext(ALICE).firestore();
        await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { accent: 'jade' }));
        await assertSucceeds(write(prefs()));
        await assertSucceeds(updateDoc(doc(alice, `users/${ALICE}`), { accent: 'indigo' }));
      });

      it('nobody else writes it', async () => {
        await assertFails(write(prefs(), BOB));
        await assertFails(updateDoc(doc(env.unauthenticatedContext().firestore(), `users/${ALICE}`), { memorizing: prefs() } as any));
      });

      it('rejects a goal that is none of those', async () => {
        for (const goal of ['pages', '', 0, false, [], {}, { kind: null, n: null }, { kind: 'pages', n: null }, { kind: 'pages' }, { n: 1 }, { kind: 'juz', n: 1 }, { kind: 'pages', n: 0 }, { kind: 'pages', n: 20.5 }, { kind: 'pages', n: '1' },
          { kind: 'ayahs', n: 0 }, { kind: 'ayahs', n: 101 }, { kind: 'ayahs', n: 1.5 }, { kind: 'minutes', n: 0 }, { kind: 'minutes', n: 481 }, { kind: 'minutes', n: 2.5 }, { kind: 'pages', n: 1, x: 1 }])
          await assertFails(write(prefs({ goal })));
      });

      it('rejects days off, hidden or a break that are none of those, and a map with more or less', async () => {
        for (const rest of [[0, 1, 2, 3, 4, 5, 6], [7], [-1], [1, 1], ['5'], null, '5', { a: 1 }]) await assertFails(write(prefs({ rest })));
        for (const hidden of [null, 1, 'yes']) await assertFails(write(prefs({ hidden })));
        for (const pausedOn of ['30 Nov', 20261130, true]) await assertFails(write(prefs({ pausedOn })));
        for (const key of ['goal', 'rest', 'hidden', 'pausedOn', 'past']) {
          const less: Record<string, unknown> = prefs();
          delete less[key];
          await assertFails(write(less));
        }
        for (const bad of [prefs({ isAdmin: true }), true, 'pages', [], 3]) await assertFails(write(bad));
      });
    });

    it('[PATH-1] rejects a path that is not one of the paths', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: 'middle' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: '' }));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: 3 } as any));
      await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { path: { beginner: true } } as any));
    });

    // Which juz boundaries the automatic juz a day goes by (SCHED-2).
    const SWITCHED = { by: 'mushaf', since: '2027-01-14', before: { anchor: '2026-10-01T13:05:00.000Z', shift: 3 } };

    it('owner can take the mushaf’s own juz boundaries, with what the schedule started from, and be put back', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      const me = doc(alice, `users/${ALICE}`);
      // The switch is one write: the mark, the new start, and today’s pages held for today.
      await assertSucceeds(
        updateDoc(me, {
          juzDays: SWITCHED,
          scheduleAnchorDate: '2026-12-25T13:05:00.000Z',
          scheduleShiftPages: 0,
          carryOver: { day: '2027-01-14', pages: Array.from({ length: 35 }, (_, i) => 42 + i), skip: 0 },
        }),
      );
      // Other updates of a marked account, from an app that knows nothing of the mark too.
      await assertSucceeds(updateDoc(me, { dailyJuzCount: 2, theme: 'light' }));
      // Put back, in one write: null, so it isn’t switched again.
      await assertSucceeds(updateDoc(me, { juzDays: null, scheduleAnchorDate: SWITCHED.before.anchor, scheduleShiftPages: 3 }));
      await assertSucceeds(updateDoc(me, { juzDays: { by: 'mushaf' } }));
      await assertSucceeds(updateDoc(me, { juzDays: deleteField() }));
    });

    it('the fullest account there is can be switched and put back: the rules stop at 1,000 expressions a request', async () => {
      // Dec 31 2026: refused until the memorizing goal was checked only when it changes.
      const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
      const past = upTo(60).map((i) => ({ to: `2026-${String(1 + (i % 12)).padStart(2, '0')}-01`, rest: [5, 6], paused: false }));
      const memorizing = { goal: { kind: 'pages', n: 2 }, rest: [5], hidden: false, pausedOn: null, past };
      await env.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), `users/${ALICE}`), {
          memorizing, memorizingPicks: upTo(114), sealsSeen: upTo(30), activeSurah: 17, countTime: true, scheduleMode: 'juz', dailyJuzCount: 1,
          whatsNewSeen: '1.0.5', accent: 'jade', path: 'hafiz', beginnerHome: 'on', carryOverMode: 'add', scheduleAnchorDate: SWITCHED.before.anchor, scheduleShiftPages: 3,
        });
      });
      const me = doc(env.authenticatedContext(ALICE).firestore(), `users/${ALICE}`);
      const today = { day: '2027-01-14', pages: upTo(35), skip: 20 };
      await assertSucceeds(updateDoc(me, { juzDays: SWITCHED, scheduleAnchorDate: '2026-12-25T13:05:00.000Z', scheduleShiftPages: 0, carryOver: today }));
      await assertSucceeds(updateDoc(me, { juzDays: null, scheduleAnchorDate: SWITCHED.before.anchor, scheduleShiftPages: 3, carryOver: null }));
      // The goal is still checked when it is what changes.
      await assertSucceeds(updateDoc(me, { memorizing: { ...memorizing, rest: [6] } }));
      await assertFails(updateDoc(me, { memorizing: { ...memorizing, rest: [9] } }));
    });

    it('rejects a mark of any other shape', async () => {
      const alice = env.authenticatedContext(ALICE).firestore();
      const { before } = SWITCHED;
      for (const bad of [
        true,
        'mushaf',
        [],
        {},
        { by: 'surah' },
        { since: SWITCHED.since, before },
        { ...SWITCHED, extra: 1 },
        // Switched, but with half of what puts it back.
        { by: 'mushaf', since: SWITCHED.since },
        { by: 'mushaf', before },
        { ...SWITCHED, since: '14 January' },
        { ...SWITCHED, since: 20270114 },
        { ...SWITCHED, before: null },
        { ...SWITCHED, before: { anchor: before.anchor } },
        { ...SWITCHED, before: { ...before, extra: 1 } },
        { ...SWITCHED, before: { ...before, anchor: 5 } },
        { ...SWITCHED, before: { ...before, anchor: '' } },
        { ...SWITCHED, before: { ...before, anchor: '2026-10-01'.repeat(5) } },
        { ...SWITCHED, before: { ...before, shift: -1 } },
        { ...SWITCHED, before: { ...before, shift: 1.5 } },
      ]) {
        await assertFails(updateDoc(doc(alice, `users/${ALICE}`), { juzDays: bad } as any));
      }
    });

    it('another user can’t mark the account', async () => {
      const bob = env.authenticatedContext(BOB).firestore();
      await assertFails(updateDoc(doc(bob, `users/${ALICE}`), { juzDays: { by: 'mushaf' } }));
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
