// The app offline: it opens from the copy on the phone, never waits forever,
// never writes defaults over an account it can't see, and every change made
// offline reaches the server once when the connection is back.
import React from 'react';
import { Text } from 'react-native';
import { act, cleanup, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Timestamp } from 'firebase/firestore';
import type { FirestorePage, FirestoreSession, FirestoreUser } from '../../types/firestore';
import type { OutboxEntry } from '../../lib/offline/ops';

// ---- the signed-in account (AuthContext) and Firebase Auth's current user
const mockSignOut = jest.fn(async () => undefined);
const mockAuth: { firebaseUser: { uid: string } | null; provisionalUid: string | null; appGone?: boolean } = {
  firebaseUser: { uid: 'u1' },
  provisionalUid: null,
};
jest.mock('../AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('firebase/auth', () => ({
  getAuth: () => {
    // Firebase's app deleted (a scenario's phone closed): Auth can't be asked any more.
    if (mockAuth.appGone) throw new Error("Firebase: No Firebase App '[DEFAULT]' has been created (app/no-app).");
    return { currentUser: mockAuth.firebaseUser, signOut: mockSignOut };
  },
}));

// ---- Firestore's listeners: the test plays the server (or its absence)
type Cb<T> = (data: T, meta: { fromCache: boolean }) => void;
const mockListeners: {
  user?: Cb<FirestoreUser | null>;
  pages?: Cb<FirestorePage[]>;
  sessions?: Cb<FirestoreSession[]>;
  userError?: (e: unknown) => void;
  subscribed: number;
} = { subscribed: 0 };
const mockService = {
  createUser: jest.fn(async () => undefined),
  initializeAllPages: jest.fn(async () => undefined),
  userDocExistsOnServer: jest.fn(async () => true),
  askAuthForAccount: jest.fn(async (): Promise<'there' | 'gone' | 'unknown'> => 'there'),
  pagesExistOnServer: jest.fn(async () => true),
  getUserFromServer: jest.fn(),
  getAllPagesFromServer: jest.fn(),
  getRecentSessionsFromServer: jest.fn(),
  createMissingPages: jest.fn(async () => 0),
};
const mockMadeUnsure = jest.fn();
jest.mock('../../lib/askAuth', () => ({ reportMadeUnsure: () => mockMadeUnsure() }));
jest.mock('../../services/firestoreService', () => {
  const actual = jest.requireActual('../../services/firestoreService');
  return {
    userUpdateFields: actual.userUpdateFields,
    isDeletingAccount: () => false,
    isResettingAccount: () => false,
    isInitializingPages: () => false,
    pagesBeingWritten: () => null,
    onPagesWritten: () => () => {},
    accountCreatorDone: () => Promise.resolve(),
    createMissingPages: (...a: unknown[]) => mockService.createMissingPages(...(a as [])),
    subscribeToUser: (cb: never, _uid: string, onError: never) => {
      mockListeners.user = cb;
      mockListeners.userError = onError;
      mockListeners.subscribed += 1;
      return () => {};
    },
    subscribeToPages: (cb: never) => {
      mockListeners.pages = cb;
      return () => {};
    },
    subscribeToSessions: (cb: never) => {
      mockListeners.sessions = cb;
      return () => {};
    },
    createUser: (...a: unknown[]) => mockService.createUser(...(a as [])),
    initializeAllPages: (...a: unknown[]) => mockService.initializeAllPages(...(a as [])),
    userDocExistsOnServer: (...a: unknown[]) => mockService.userDocExistsOnServer(...(a as [])),
    askAuthForAccount: (...a: unknown[]) => mockService.askAuthForAccount(...(a as [])),
    pagesExistOnServer: (...a: unknown[]) => mockService.pagesExistOnServer(...(a as [])),
    getUserFromServer: (...a: unknown[]) => mockService.getUserFromServer(...(a as [])),
    getAllPagesFromServer: (...a: unknown[]) => mockService.getAllPagesFromServer(...(a as [])),
    getRecentSessionsFromServer: (...a: unknown[]) => mockService.getRecentSessionsFromServer(...(a as [])),
    // Pages logged by hand (ACT-16): every account has the Activity blocks, so the self-heal reads them.
    getManualRevisionItems: async () => [],
  };
});

// ---- the server the outbox writes to: refuses to answer while offline
const mockServer = { online: false, applied: [] as { uid: string; entry: OutboxEntry }[] };
jest.mock('../../lib/offline/apply', () => ({
  applyEntry: async (uid: string, entry: OutboxEntry) => {
    if (!mockServer.online) {
      throw Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' });
    }
    mockServer.applied.push({ uid, entry });
  },
}));

// ---- the network as NetInfo sees it
const mockNet: { listener?: (s: { isConnected: boolean; isInternetReachable: boolean }) => void } = {};
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (l: never) => {
      mockNet.listener = l;
      return () => {};
    },
  },
}));

jest.mock('../../lib/firebase', () => ({ db: {}, updateAuthDisplayName: jest.fn(async () => undefined) }));
jest.mock('../../lib/notifications', () => ({ scheduleDailyReminder: jest.fn(async () => undefined) }));
jest.mock('../../lib/updateChannel', () => ({ applyUpdateChannel: jest.fn(() => null) }));
jest.mock('../../lib/recordings', () => ({
  deleteRecordings: jest.fn(async () => undefined),
  isRevisionRecordingOf: () => () => false,
}));
jest.mock('@sentry/react-native', () => ({ setTag: jest.fn() }));
jest.mock('../../lib/logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

import { AppProvider, useApp, SERVER_WAIT_MS } from '../AppContext';
import { writeAccountPart, readAccount } from '../../lib/offline/accountCache';
import { enqueue, loadOutbox, resetOutboxForTests } from '../../lib/offline/outbox';
import { resetSyncForTests, settleSync } from '../../lib/offline/sync';
import { CURRENT_RELEASE } from '../../lib/help/whatsNew';
import { storeAppBefore105 } from '../../lib/release/testing';

// Written for the store app's screens before 1.0.5: they stay tested, switched off (lib/release/testing).
beforeEach(() => storeAppBefore105(true));
afterEach(() => storeAppBefore105(false));

// ---- an account
const ts = (iso: string) => Timestamp.fromMillis(new Date(iso).getTime());
const fsUser: FirestoreUser = {
  uid: 'u1',
  email: 'a@example.com',
  displayName: 'Asiyah',
  createdAt: ts('2026-09-01T00:00:00Z'),
  updatedAt: ts('2026-11-01T00:00:00Z'),
  lastActiveAt: ts('2026-11-01T00:00:00Z'),
  onboardingComplete: true,
  dailyPageCapacity: 20,
  notifications: { enabled: false, reminderTime: '08:00' },
  scheduleAnchorDate: '2026-09-01T00:00:00.000Z',
} as unknown as FirestoreUser;
const fsPages: FirestorePage[] = Array.from({ length: 604 }, (_, i) => ({
  pageNumber: i + 1,
  status: i < 40 ? 'memorized' : 'not_memorized',
  dateMemorized: null,
  lastRevisedAt: null,
  weaknessRating: 4,
  totalRevisionCount: 0,
  skipCount: 0,
  updatedAt: ts('2026-11-01T00:00:00Z'),
})) as FirestorePage[];
const yesterday: FirestoreSession = {
  id: '2026-11-01',
  date: '2026-11-01',
  state: 'COMPLETED',
  createdAt: ts('2026-11-01T08:00:00Z'),
  updatedAt: ts('2026-11-01T08:30:00Z'),
  completedAt: null,
  durationMinutes: 25,
  assignedPages: [1, 2],
  totalAssignedPages: 2,
  pagesRevised: [1, 2],
  pagesSkipped: [],
  weaknessUpdates: [],
  completionPercentage: 100,
};

async function keepCopyOnPhone() {
  await writeAccountPart('u1', 'user', fsUser);
  await writeAccountPart('u1', 'pages', fsPages);
  await writeAccountPart('u1', 'sessions', [yesterday]);
}

let app: ReturnType<typeof useApp>;
function Probe() {
  app = useApp();
  return <Text>{app.loading ? 'loading' : 'ready'}</Text>;
}
const view = () =>
  render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  );
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
const goOffline = () => act(() => mockNet.listener?.({ isConnected: false, isInternetReachable: false }));
const goOnline = async () => {
  mockServer.online = true;
  await act(async () => mockNet.listener?.({ isConnected: true, isInternetReachable: true }));
  await act(async () => settleSync('u1'));
};

afterEach(() => {
  // Retry timers of a run that waited for the network.
  resetSyncForTests();
});

beforeEach(async () => {
  jest.useRealTimers();
  await AsyncStorage.clear();
  resetOutboxForTests();
  resetSyncForTests();
  mockAuth.firebaseUser = { uid: 'u1' };
  mockAuth.provisionalUid = null;
  mockAuth.appGone = false;
  mockServer.online = false;
  mockServer.applied = [];
  Object.values(mockService).forEach((f) => f.mockClear());
  delete mockListeners.user;
  delete mockListeners.pages;
  delete mockListeners.sessions;
  delete mockListeners.userError;
  mockListeners.subscribed = 0;
});

describe('cold start offline', () => {
  it('with a copy on the phone: Home at once, from the copy, and "offline"', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    goOffline();
    expect(app.loading).toBe(false);
    expect(app.connectionNeeded).toBe(false);
    expect(app.onboardingComplete).toBe(true);
    expect(app.user?.name).toBe('Asiyah');
    expect(app.pages).toHaveLength(604);
    expect(app.logs.map((l) => l.id)).toEqual(['2026-11-01']);

    // Firestore's memory answers (empty: nothing cached on a cold start).
    act(() => {
      mockListeners.user!(null, { fromCache: true });
      mockListeners.pages!([], { fromCache: true });
      mockListeners.sessions!([], { fromCache: true });
    });
    expect(app.offline).toBe(true);
    // The empty answer changes nothing, and writes nothing (the old bug: blank
    // pages over real progress when the phone came back online).
    expect(app.pages.filter((p) => p.status === 'memorized')).toHaveLength(40);
    expect(app.logs).toHaveLength(1);
    expect(mockService.createUser).not.toHaveBeenCalled();
    expect(mockService.initializeAllPages).not.toHaveBeenCalled();
    expect(app.pendingChanges).toBe(0);
  });

  it('first launch offline (no copy): "Connect to the internet to set up", never onboarding or defaults; then it carries on', async () => {
    view();
    await settle();
    expect(app.loading).toBe(true);
    goOffline();
    act(() => mockListeners.user!(null, { fromCache: true }));
    expect(app.connectionNeeded).toBe(true);
    expect(app.loading).toBe(false);
    expect(app.onboardingComplete).toBe(false);
    expect(mockService.createUser).not.toHaveBeenCalled();
    expect(mockService.initializeAllPages).not.toHaveBeenCalled();

    // The connection comes back and the server answers.
    act(() => {
      mockListeners.user!(fsUser, { fromCache: false });
      mockListeners.pages!(fsPages, { fromCache: false });
      mockListeners.sessions!([yesterday], { fromCache: false });
    });
    expect(app.connectionNeeded).toBe(false);
    expect(app.loading).toBe(false);
    expect(app.onboardingComplete).toBe(true);
    // And the copy is kept for next time.
    await waitFor(async () => expect(await readAccount('u1')).not.toBeNull());
  });

  it('no copy and no answer (a slow network): the connect screen after a few seconds, not an endless spinner', async () => {
    jest.useFakeTimers();
    view();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(app.loading).toBe(true);
    expect(app.connectionNeeded).toBe(false);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(SERVER_WAIT_MS);
    });
    expect(app.connectionNeeded).toBe(true);
    // NetInfo saying "offline" shows it at once, too (checked in the next test).
  });

  // SYNC-7 (Majd, Nov 28 2026: "everyone i login for a split second i get the no wifi / disconnected "error" screen"):
  // every sign-in reads the user document once, so Firestore's first answer comes from its memory while it connects.
  it.each([
    ['no copy (a sign-in on this phone)', false],
    ['a copy on the phone', true],
  ])(
    '[SYNC-7] online, Firestore answering from its memory first is not offline (%s): no connect screen, no "Offline"; the server silent 6 s is',
    async (_, copy) => {
      jest.useFakeTimers();
      if (copy) await keepCopyOnPhone();
      view();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });
      act(() => mockListeners.user!(fsUser, { fromCache: true }));
      expect(app.connectionNeeded).toBe(false);
      expect(app.offline).toBe(false);
      // The server answers a moment later: never offline.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(800);
      });
      act(() => {
        mockListeners.user!(fsUser, { fromCache: false });
        mockListeners.pages!(fsPages, { fromCache: false });
        mockListeners.sessions!([yesterday], { fromCache: false });
      });
      expect(app.connectionNeeded).toBe(false);
      expect(app.offline).toBe(false);
      expect(app.user?.name).toBe('Asiyah');
      // Later the connection drops without NetInfo noticing: Firestore's memory again, and after 6 s of silence, "Offline".
      act(() => mockListeners.user!(fsUser, { fromCache: true }));
      expect(app.offline).toBe(false);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(SERVER_WAIT_MS);
      });
      expect(app.offline).toBe(true);
      // The server back: not offline.
      act(() => mockListeners.user!(fsUser, { fromCache: false }));
      expect(app.offline).toBe(false);
    },
  );

  it('NetInfo offline with no copy: the connect screen straight away', async () => {
    view();
    await settle();
    goOffline();
    expect(app.connectionNeeded).toBe(true);
  });
});

describe('changes made offline', () => {
  const today = '2026-11-02';

  async function reviseOffline() {
    await keepCopyOnPhone();
    const r = view();
    await settle();
    goOffline();
    // A revision session: two pages marked done, then finished.
    const updated = app.pages.map((p) =>
      p.pageNumber === 3 || p.pageNumber === 4
        ? { ...p, lastRevisedDate: '2026-11-02T09:00:00.000Z', totalRevisionCount: 1 }
        : p,
    );
    await act(async () => {
      await app.updatePages(updated, [3, 4]);
      await app.addLog({
        date: today,
        assignedPages: [3, 4, 5],
        pagesRevised: [3, 4],
        pagesSkipped: [],
        weaknessUpdates: [{ page: 4, rating: 2 }],
        durationMinutes: 12,
      });
    });
    return r;
  }

  it('are saved on the phone and shown at once, without waiting for the server', async () => {
    await reviseOffline();
    expect(app.pendingChanges).toBe(2);
    expect(app.pages[2].lastRevisedDate).toBe('2026-11-02T09:00:00.000Z');
    expect(app.logs[0]).toMatchObject({ id: today, pagesRevised: [3, 4], durationMinutes: 12 });
    expect(mockServer.applied).toEqual([]);
  });

  it('survive the app being closed offline', async () => {
    const r = await reviseOffline();
    r.unmount();
    // A new launch, still offline.
    resetOutboxForTests();
    resetSyncForTests();
    view();
    await settle();
    expect(app.loading).toBe(false);
    expect(app.pendingChanges).toBe(2);
    expect(app.logs[0]).toMatchObject({ id: today, pagesRevised: [3, 4] });
    expect(app.pages[3].totalRevisionCount).toBe(1);
  });

  it('going online mid-session: everything reaches the server once, in order, and later changes go straight away', async () => {
    await reviseOffline();
    await goOnline();
    expect(mockServer.applied.map((a) => a.entry.op.kind)).toEqual(['pages', 'session.add']);
    expect(app.pendingChanges).toBe(0);
    // Still shown while the server's snapshot is on its way.
    expect(app.logs[0]).toMatchObject({ id: today, pagesRevised: [3, 4] });
    // The next page of the same session, now online.
    await act(async () => {
      await app.addLog({
        date: today,
        assignedPages: [3, 4, 5],
        pagesRevised: [5],
        pagesSkipped: [],
        weaknessUpdates: [],
        durationMinutes: 3,
      });
    });
    await act(async () => settleSync('u1'));
    expect(mockServer.applied.map((a) => a.entry.op.kind)).toEqual(['pages', 'session.add', 'session.add']);
    // No change was sent twice.
    const ids = mockServer.applied.map((a) => a.entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(app.logs[0].pagesRevised).toEqual([3, 4, 5]);
    expect(app.logs[0].durationMinutes).toBe(15);
    expect(await loadOutbox('u1')).toEqual([]);
  });

  it('nothing is rebuilt from the copy alone: the self-heal waits for the server’s pages and sessions', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    // The copy's pages say nothing was revised although yesterday's session
    // revised pages 1 and 2: online this is healed, but not from the copy.
    expect(app.pendingChanges).toBe(0);
    act(() => {
      mockListeners.pages!(fsPages, { fromCache: false });
      mockListeners.sessions!([yesterday], { fromCache: false });
    });
    await settle();
    expect(app.pendingChanges).toBe(1);
  });

  it('pages already healed are not rewritten (they were, unchanged, on every launch)', async () => {
    const healed = fsPages.map((p) =>
      p.pageNumber <= 2 ? { ...p, lastRevisedAt: ts('2026-11-01T00:00:00Z'), totalRevisionCount: 1 } : p,
    );
    view();
    await settle();
    act(() => {
      mockListeners.user!(fsUser, { fromCache: false });
      mockListeners.pages!(healed, { fromCache: false });
      mockListeners.sessions!([yesterday], { fromCache: false });
    });
    await settle();
    expect(app.pendingChanges).toBe(0);
  });

  it('pull to refresh offline keeps what is shown', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    goOffline();
    await act(async () => {
      await app.loadData();
    });
    expect(app.pages).toHaveLength(604);
    expect(app.logs).toHaveLength(1);
    expect(app.error).toBeNull();
  });
});

// Firestore's first answer for the pages can lack one this app has just written: a write acknowledged before that answer
// leaves the SDK nothing to show for the page until the server sends it (measured Nov 29 2026, SDK and emulator alone: 603
// documents, then 604). Seen as a lost unmark in CI (runs 46314834468 and 46320767382).
describe('[SYNC-8] a page just written, missing from the server’s first answer', () => {
  const page = (n: number) => app.pages.find((p) => p.pageNumber === n);
  const without = (...gone: number[]) => fsPages.filter((p) => !gone.includes(p.pageNumber));
  const answer = (pages: FirestorePage[]) => act(() => mockListeners.pages!(pages, { fromCache: false }));
  const save = async (numbers: number[], status: 'memorized' | 'not_memorized') => {
    // As every screen saves: from the pages it is shown.
    const next = app.pages.map((p) =>
      numbers.includes(p.pageNumber)
        ? { ...p, status, dateMemorized: status === 'memorized' ? '2026-11-02T09:00:00.000Z' : null }
        : p,
    );
    await act(async () => app.updatePages(next, numbers));
    await settle();
  };
  const sent = () =>
    mockServer.applied.flatMap((a) =>
      a.entry.op.kind === 'pages' ? a.entry.op.pages.map((p) => [p.pageNumber, p.status]) : [],
    );
  async function coldStart() {
    await keepCopyOnPhone();
    mockServer.online = true;
    mockService.getUserFromServer.mockResolvedValue(fsUser);
    view();
    await settle();
    act(() => mockListeners.user!(fsUser, { fromCache: false }));
  }

  it('stays as it was written, and what is done to it then isn’t lost', async () => {
    await coldStart();
    await save([50], 'memorized');
    await act(async () => settleSync('u1'));
    answer(without(50));
    expect(app.pages).toHaveLength(604);
    expect(page(50)?.status).toBe('memorized');
    expect(app.pages.map((p) => p.pageNumber)).toEqual(fsPages.map((p) => p.pageNumber));
    // Not the half-made account of a sign-up that stopped part way (ONBOARD-1): nothing to create.
    expect(mockService.createMissingPages).not.toHaveBeenCalled();
    await save([50], 'not_memorized');
    await act(async () => settleSync('u1'));
    expect(sent()).toEqual([
      [50, 'memorized'],
      [50, 'not_memorized'],
    ]);
    // The answer that has it, read between the two, then the next.
    answer(fsPages);
    expect(page(50)?.status).toBe('not_memorized');
  });

  it('several at once, and one still waiting to be sent', async () => {
    await coldStart();
    await save([50, 51, 52], 'memorized');
    await act(async () => settleSync('u1'));
    mockServer.online = false;
    await save([53], 'memorized');
    answer(without(50, 51, 52, 53));
    for (const n of [50, 51, 52]) expect([n, page(n)?.status]).toEqual([n, 'memorized']);
  });

  it('a rating taken back in that moment isn’t lost, nor are two changes in a row', async () => {
    await coldStart();
    const rate = async (weaknessRating: 1 | 4) => {
      const next = app.pages.map((p) => (p.pageNumber === 10 ? { ...p, weaknessRating } : p));
      await act(async () => app.updatePages(next, [10]));
      await settle();
    };
    await rate(1);
    await act(async () => settleSync('u1'));
    answer(without(10));
    expect([app.pages.length, page(10)?.weaknessRating]).toEqual([604, 1]);
    await rate(4);
    await save([10], 'not_memorized');
    await act(async () => settleSync('u1'));
    const ops = mockServer.applied.flatMap((a) => (a.entry.op.kind === 'pages' ? a.entry.op.pages : []));
    expect(ops.map(({ pageNumber: _n, ...fields }) => fields)).toEqual([
      { weaknessRating: 1 },
      { weaknessRating: 4 },
      { status: 'not_memorized' },
    ]);
    expect([page(10)?.weaknessRating, page(10)?.status]).toEqual([4, 'not_memorized']);
  });

  it('the connection lost in that moment, a change made meanwhile, and the connection back: it is sent', async () => {
    await coldStart();
    await save([50], 'memorized');
    await act(async () => settleSync('u1'));
    answer(without(50));
    mockServer.online = false;
    goOffline();
    act(() => mockListeners.pages!(without(50), { fromCache: true }));
    await save([50], 'not_memorized');
    // The page, and beside it the plan's place kept for today (SCHED-5: a page memorized or not moves no day).
    expect([page(50)?.status, app.pendingChanges]).toEqual(['not_memorized', 2]);
    await goOnline();
    expect(sent()).toEqual([
      [50, 'memorized'],
      [50, 'not_memorized'],
    ]);
    answer(fsPages);
    expect([page(50)?.status, app.pendingChanges]).toEqual(['not_memorized', 0]);
  });

  it('an answer that is genuinely newer, from another phone, wins', async () => {
    await coldStart();
    await save([50], 'memorized');
    await act(async () => settleSync('u1'));
    // Straight away, or after the answer without it.
    answer(without(50));
    const theirs = fsPages.map((p) =>
      p.pageNumber === 50 ? ({ ...p, status: 'learning', verses: [2030] } as FirestorePage) : p,
    );
    answer(theirs);
    expect([page(50)?.status, page(50)?.verses]).toEqual(['in_progress', [2030]]);
    // And a page gone from a later answer isn't brought back as this phone wrote it.
    answer(theirs.filter((p) => p.pageNumber !== 50));
    expect(page(50)).toBeUndefined();
  });

  it('changes everywhere else in the same answer show as the server has them', async () => {
    await coldStart();
    await save([50], 'memorized');
    await act(async () => settleSync('u1'));
    answer(
      without(50).map((p) =>
        p.pageNumber === 60 ? ({ ...p, status: 'memorized', weaknessRating: 2 } as FirestorePage) : p,
      ),
    );
    expect([page(60)?.status, page(60)?.weaknessRating, page(50)?.status]).toEqual(['memorized', 2, 'memorized']);
  });

  it('once an answer has it, the server’s answers are what shows again', async () => {
    await coldStart();
    await save([50], 'memorized');
    await act(async () => settleSync('u1'));
    answer(without(50));
    answer(fsPages.map((p) => (p.pageNumber === 50 ? ({ ...p, status: 'memorized' } as FirestorePage) : p)));
    answer(fsPages);
    expect(page(50)?.status).toBe('not_memorized');
  });

  it('a page the server lacks that this app never wrote is still created (ONBOARD-1)', async () => {
    await coldStart();
    answer(without(601, 602, 603, 604));
    expect(app.pages).toHaveLength(600);
    await settle();
    expect(mockService.createMissingPages).toHaveBeenCalledTimes(1);
  });

  it('signed out, nothing of it is kept for the next account', async () => {
    const shown = view;
    await coldStart();
    await save([50], 'memorized');
    await act(async () => settleSync('u1'));
    mockAuth.firebaseUser = { uid: 'u2' };
    cleanup();
    await writeAccountPart('u2', 'user', { ...fsUser, uid: 'u2' });
    await writeAccountPart('u2', 'pages', fsPages);
    shown();
    await settle();
    answer(without(50));
    expect(app.pages).toHaveLength(603);
  });
});

describe('the review’s cases', () => {
  it('a save built on an older copy sends only what it changes (another phone’s newer plan stays)', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    goOffline();
    await act(async () => {
      await app.saveUser({ ...app.user!, reciter: 'minshawi' });
    });
    mockServer.online = true;
    await act(async () => {
      mockNet.listener?.({ isConnected: true, isInternetReachable: true });
      await settleSync('u1');
    });
    expect(mockServer.applied.map((a) => a.entry.op)).toEqual([{ kind: 'user', fields: { reciter: 'minshawi' } }]);
  });

  it('a page change sends only the fields that changed (not status or the memorized date)', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    goOffline();
    const updated = app.pages.map((p) => (p.pageNumber === 3 ? { ...p, totalRevisionCount: 1 } : p));
    await act(async () => {
      await app.updatePages(updated, [3]);
    });
    expect(app.pendingChanges).toBe(1);
    await goOnline();
    expect(mockServer.applied[0].entry.op).toEqual({
      kind: 'pages',
      pages: [{ pageNumber: 3, totalRevisionCount: 1 }],
    });
  });

  it('a change the server took is in the copy on the phone before it leaves the outbox', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    goOffline();
    await act(async () => {
      await app.addLog({
        date: '2026-11-02',
        assignedPages: [3],
        pagesRevised: [3],
        pagesSkipped: [],
        weaknessUpdates: [],
        durationMinutes: 4,
      });
    });
    await goOnline();
    // No snapshot has come (the listener didn't fire), and the copy has it anyway.
    const copy = await readAccount('u1');
    expect(copy!.sessions.map((x) => x.id)).toContain('2026-11-02');
    expect(await loadOutbox('u1')).toEqual([]);
  });

  it('a listener that ends in an error is subscribed again (after a pause)', async () => {
    jest.useFakeTimers();
    await keepCopyOnPhone();
    view();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(mockListeners.subscribed).toBe(1);
    act(() => mockListeners.userError!(Object.assign(new Error('denied'), { code: 'permission-denied' })));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5_000);
    });
    expect(mockListeners.subscribed).toBe(2);
    // The data stayed on screen meanwhile.
    expect(app.pages).toHaveLength(604);
  });

  it('"Try again" subscribes again at once', async () => {
    view();
    await settle();
    goOffline();
    act(() => mockListeners.user!(null, { fromCache: true }));
    expect(app.connectionNeeded).toBe(true);
    const before = mockListeners.subscribed;
    act(() => app.retryConnection());
    await settle();
    expect(mockListeners.subscribed).toBe(before + 1);
  });
});

describe('a sign-in that lapsed offline', () => {
  it('while Firebase Auth checks it, the saved account’s copy shows and changes wait; nothing is sent until it is confirmed', async () => {
    await keepCopyOnPhone();
    mockAuth.firebaseUser = null;
    mockAuth.provisionalUid = 'u1';
    mockServer.online = true;
    const r = view();
    await settle();
    expect(app.loading).toBe(false);
    expect(app.onboardingComplete).toBe(true);
    await act(async () => {
      await app.saveUser({ ...app.user!, dailyPageCapacity: 10 });
    });
    expect(app.user?.dailyPageCapacity).toBe(10);
    await act(async () => settleSync('u1'));
    expect(mockServer.applied).toEqual([]);

    // Auth comes back: the sign-in is no longer valid. The app shows sign-in;
    // the change stays on the phone for this account.
    mockAuth.provisionalUid = null;
    r.rerender(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    await settle();
    expect(app.isAuthenticated).toBe(false);
    expect(app.user).toBeNull();
    resetOutboxForTests();
    expect((await loadOutbox('u1')).map((e) => e.op.kind)).toEqual(['user']);

    // Signing in again as the same account sends it.
    mockAuth.firebaseUser = { uid: 'u1' };
    r.rerender(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    await settle();
    await act(async () => settleSync('u1'));
    expect(mockServer.applied.map((a) => a.entry.op)).toEqual([
      { kind: 'user', fields: expect.objectContaining({ dailyPageCapacity: 10 }) },
    ]);
  });

  it('Auth keeps an expired sign-in offline (it can’t check it): Home from the copy, changes wait, and go once online', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    goOffline();
    await act(async () => {
      await app.completeOnboarding();
    });
    await act(async () => settleSync('u1'));
    expect(mockServer.applied).toEqual([]);
    expect(app.pendingChanges).toBe(1);
    await goOnline();
    expect(mockServer.applied).toHaveLength(1);
    expect(app.pendingChanges).toBe(0);
  });
});

describe('an account reset on the server (functions/scripts/reset-account.js)', () => {
  const resetAt = Date.parse('2026-11-02T23:00:00Z');
  const resetUser = {
    ...fsUser,
    onboardingComplete: false,
    createdAt: Timestamp.fromMillis(resetAt),
    dataResetAt: Timestamp.fromMillis(resetAt),
  } as FirestoreUser;
  const newPages = fsPages.map((p) => ({ ...p, status: 'not_memorized' })) as FirestorePage[];
  const oldChange: OutboxEntry['op'] = { kind: 'pages', pages: [{ pageNumber: 3, totalRevisionCount: 7 }] };

  afterEach(() => mockService.getUserFromServer.mockReset());

  it('a cold start after it: nothing from before is sent, the old copy goes, and the account starts at onboarding', async () => {
    await keepCopyOnPhone();
    await enqueue('u1', oldChange, resetAt - 60_000);
    await enqueue('u1', { kind: 'user', fields: { onboardingComplete: true } }, resetAt - 60_000);
    resetOutboxForTests();
    mockServer.online = true;
    mockService.getUserFromServer.mockResolvedValue(resetUser);
    view();
    await settle();
    await act(async () => settleSync('u1'));

    // The outbox checked the server before sending, and dropped the old changes.
    expect(mockService.getUserFromServer).toHaveBeenCalledWith('u1');
    expect(mockServer.applied).toEqual([]);
    expect(app.pendingChanges).toBe(0);
    resetOutboxForTests();
    expect(await loadOutbox('u1')).toEqual([]);
    // The copy's pages and sessions are gone, on screen and on the phone.
    expect(app.loading).toBe(true);
    expect(app.logs).toEqual([]);
    expect(await readAccount('u1')).toBeNull();

    // The server's snapshots: onboarding, with the new pages.
    act(() => {
      mockListeners.user!(resetUser, { fromCache: false });
      mockListeners.pages!(newPages, { fromCache: false });
      mockListeners.sessions!([], { fromCache: false });
    });
    expect(app.loading).toBe(false);
    expect(app.onboardingComplete).toBe(false);
    expect(app.pages.filter((p) => p.status === 'memorized')).toHaveLength(0);
  });

  it('while the app is open: changes waiting from before it are dropped; changes after it are sent', async () => {
    await keepCopyOnPhone();
    view();
    await settle();
    act(() => {
      mockListeners.user!(fsUser, { fromCache: false });
      mockListeners.pages!(fsPages, { fromCache: false });
      mockListeners.sessions!([yesterday], { fromCache: false });
    });
    await settle();
    goOffline();
    const updated = app.pages.map((p) => (p.pageNumber === 3 ? { ...p, totalRevisionCount: 7 } : p));
    await act(async () => {
      await app.updatePages(updated, [3]);
    });
    // The change, and the start-up self-heal's (yesterday's pages).
    expect(app.pendingChanges).toBe(2);

    // The admin resets it; the listener hears.
    await act(async () => {
      mockListeners.user!(resetUser, { fromCache: false });
      mockListeners.pages!(newPages, { fromCache: false });
      mockListeners.sessions!([], { fromCache: false });
    });
    await settle();
    expect(app.pendingChanges).toBe(0);
    await goOnline();
    expect(mockServer.applied).toEqual([]);

    // A change made now belongs to the new account and goes.
    await act(async () => {
      await app.completeOnboarding();
    });
    await act(async () => settleSync('u1'));
    // Onboarding marks the release it ran on, so What's new never shows to it (NEW-1).
    expect(mockServer.applied.map((a) => a.entry.op)).toEqual([
      { kind: 'user', fields: { onboardingComplete: true, whatsNewSeen: CURRENT_RELEASE.id } },
    ]);
  });

  it('signed out since (no copy): only the changes made before the reset are dropped', async () => {
    await enqueue('u1', oldChange, resetAt - 60_000);
    await enqueue('u1', { kind: 'usage', seconds: 30 }, resetAt + 60_000);
    resetOutboxForTests();
    mockServer.online = true;
    mockService.getUserFromServer.mockResolvedValue(resetUser);
    view();
    await settle();
    await act(async () => settleSync('u1'));
    expect(mockServer.applied.map((a) => a.entry.op)).toEqual([{ kind: 'usage', seconds: 30 }]);
  });

  it('a copy made after the reset: nothing is dropped', async () => {
    await writeAccountPart('u1', 'user', resetUser);
    await writeAccountPart('u1', 'pages', newPages);
    await enqueue('u1', oldChange, resetAt + 60_000);
    resetOutboxForTests();
    mockServer.online = true;
    mockService.getUserFromServer.mockResolvedValue(resetUser);
    view();
    await settle();
    await act(async () => settleSync('u1'));
    expect(mockServer.applied.map((a) => a.entry.op)).toEqual([oldChange]);
    expect(await readAccount('u1')).not.toBeNull();
  });

  it('nothing is sent until the check can be made', async () => {
    await keepCopyOnPhone();
    await enqueue('u1', oldChange, resetAt - 60_000);
    resetOutboxForTests();
    mockServer.online = true;
    mockService.getUserFromServer.mockRejectedValue(
      Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' }),
    );
    view();
    await settle();
    await act(async () => settleSync('u1'));
    expect(mockServer.applied).toEqual([]);
    expect(app.pendingChanges).toBe(1);

    // The server can be read again, and has no reset: the change goes.
    mockService.getUserFromServer.mockResolvedValue(fsUser);
    goOffline();
    await goOnline();
    expect(mockServer.applied.map((a) => a.entry.op)).toEqual([oldChange]);
  });
});

describe('online, as before', () => {
  // Missing on the server: Auth is asked twice, five seconds apart, and the server again (ACCOUNT-9).
  const missing = async () => {
    jest.useFakeTimers();
    mockService.userDocExistsOnServer.mockResolvedValueOnce(false).mockResolvedValueOnce(false);
    view();
    const run = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
    await run(10);
    act(() => mockListeners.user!(null, { fromCache: true }));
    await run(10);
    expect(mockService.userDocExistsOnServer).not.toHaveBeenCalled();
    act(() => mockListeners.user!(null, { fromCache: false }));
    await run(10);
    return run;
  };
  afterEach(() => {
    mockService.userDocExistsOnServer.mockReset().mockImplementation(async () => true);
    jest.useRealTimers();
  });

  it('a missing user document is created only once the server confirms it is missing, and Auth twice that the account exists', async () => {
    const run = await missing();
    expect(mockService.userDocExistsOnServer).toHaveBeenCalledWith('u1');
    expect(mockService.askAuthForAccount).toHaveBeenCalledTimes(1);
    expect(mockService.askAuthForAccount).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }));
    expect(mockService.createUser).not.toHaveBeenCalled();
    await run(5_000);
    expect(mockService.askAuthForAccount).toHaveBeenCalledTimes(2);
    expect(mockService.createUser).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }));
  });

  it('[ACCOUNT-9] an account deleted on another phone is never made again, asked the first time or the second', async () => {
    mockService.askAuthForAccount.mockResolvedValueOnce('there').mockResolvedValueOnce('gone');
    const run = await missing();
    await run(60_000);
    expect(mockService.askAuthForAccount).toHaveBeenCalledTimes(2);
    expect(mockService.createUser).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<void>, number]>([
    ['Firebase signs it out itself', () => Promise.resolve(), 0],
    [
      'Firebase cannot (no connection by then): it is signed out here',
      () => Promise.reject(new Error('auth/network-request-failed')),
      1,
    ],
  ])('[ACCOUNT-9] an account that was deleted ends signed out: %s', async (_, reload, signedOutHere) => {
    const asked = jest.fn(reload);
    mockSignOut.mockClear();
    mockAuth.firebaseUser = { uid: 'u1', reload: asked } as never;
    mockService.askAuthForAccount.mockResolvedValueOnce('gone');
    const run = await missing();
    await run(1_000);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledTimes(signedOutHere);
    expect(mockService.createUser).not.toHaveBeenCalled();
  });

  it('[ACCOUNT-9] with no answer from Auth it asks again, and after the third it makes it as it always did: about 25 s', async () => {
    mockService.askAuthForAccount.mockImplementation(async () => 'unknown');
    const run = await missing();
    mockService.userDocExistsOnServer.mockReset().mockImplementation(async () => false);
    await run(4_900);
    expect(mockService.askAuthForAccount).toHaveBeenCalledTimes(1);
    await run(15_000);
    expect(mockService.askAuthForAccount).toHaveBeenCalledTimes(2);
    expect(mockService.createUser).not.toHaveBeenCalled();
    await run(10_000);
    expect(mockService.createUser).toHaveBeenCalledTimes(1);
    expect(mockService.createUser).toHaveBeenCalledWith(expect.objectContaining({ uid: 'u1' }));
    // Seen in Sentry, once, so it can be told how often this happens.
    expect(mockMadeUnsure).toHaveBeenCalledTimes(1);
    mockService.askAuthForAccount.mockReset().mockImplementation(async () => 'there');
  });

  it('[ACCOUNT-9] an answer that comes the second time is taken: there, it is made; gone, never', async () => {
    mockService.askAuthForAccount.mockResolvedValueOnce('unknown').mockResolvedValueOnce('gone');
    const run = await missing();
    mockService.userDocExistsOnServer.mockReset().mockImplementation(async () => false);
    await run(120_000);
    expect(mockService.askAuthForAccount).toHaveBeenCalledTimes(2);
    expect(mockService.createUser).not.toHaveBeenCalled();
  });

  it('[ACCOUNT-9] an account with no pages gets them only while its document is on the server', async () => {
    jest.useFakeTimers();
    mockService.pagesExistOnServer.mockResolvedValue(false);
    mockService.userDocExistsOnServer.mockResolvedValue(false);
    view();
    const run = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
    await run(10);
    act(() => mockListeners.pages!([], { fromCache: false }));
    await run(4_000);
    expect(mockService.initializeAllPages).not.toHaveBeenCalled();
    mockService.userDocExistsOnServer.mockResolvedValue(true);
    await run(60_000);
    expect(mockService.initializeAllPages).toHaveBeenCalledWith('u1');
    mockService.pagesExistOnServer.mockReset().mockImplementation(async () => true);
  });
});

describe('closing while missing pages are being created', () => {
  it('a failure that comes after the screen has gone schedules nothing and asks Firebase nothing', async () => {
    jest.useFakeTimers();
    let fail!: (err: unknown) => void;
    mockService.createMissingPages.mockImplementationOnce(
      () =>
        new Promise<number>((_resolve, reject) => {
          fail = reject;
        }),
    );
    const { unmount } = view();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });
    // A sign-up that stopped between its batches: 450 of the 604 pages, so the rest are created.
    act(() => mockListeners.user!(fsUser, { fromCache: false }));
    act(() => mockListeners.pages!(fsPages.slice(0, 450), { fromCache: false }));
    expect(mockService.createMissingPages).toHaveBeenCalledTimes(1);

    // Closed while that is on its way; it fails afterwards (Firestore shutting down). Its retry
    // used to be scheduled anyway, after the timers were cleared, and asked Auth with no app
    // there: a scenario that ran next failed with "No Firebase App" (Preview run 42443712061, Nov 8 2026).
    unmount();
    mockAuth.appGone = true;
    await act(async () => {
      fail(Object.assign(new Error('Firestore shutting down'), { code: 'aborted' }));
      await jest.advanceTimersByTimeAsync(120_000);
    });
    expect(mockService.createMissingPages).toHaveBeenCalledTimes(1);
  });
});
