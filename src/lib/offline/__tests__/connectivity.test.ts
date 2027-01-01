// When the phone counts as offline (SYNC-7), with NetInfo's own JavaScript: on iOS it decides "no internet" there, from
// one small request a minute (15 s to answer, asked again 5 s after a failure). Only the phone is a stand-in: the native
// module's word on the connection, and what each of those requests meets.

type Answer = 'ok' | 'fails' | 'hangs' | { after: number };
/** The phone: its connection as the native module gives it, and the app in front or away. */
const mockPhone = {
  connection: {} as Record<string, unknown>,
  onConnection: new Set<(s: unknown) => void>(),
  appState: 'active',
  onAppState: undefined as ((s: string) => void) | undefined,
};
jest.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return mockPhone.appState;
    },
    addEventListener: (_: string, l: (s: string) => void) => {
      mockPhone.onAppState = l;
      return { remove: () => (mockPhone.onAppState = undefined) };
    },
  },
  NativeModules: { RNCNetInfo: { getCurrentState: async () => mockPhone.connection, configure: () => undefined } },
  NativeEventEmitter: class {
    addListener(_: string, l: (s: unknown) => void) {
      mockPhone.onConnection.add(l);
      return { remove: () => mockPhone.onConnection.delete(l) };
    }
  },
  Platform: { OS: 'ios' },
}));
jest.mock('firebase/firestore', () => ({
  disableNetwork: jest.fn(async () => undefined),
  enableNetwork: jest.fn(async () => undefined),
}));
jest.mock('../../firebase', () => ({ db: {} }));
jest.mock('../../logger', () => ({ logger: { log: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

/** What the next checks meet, in order; the last one goes on. */
let answers: Answer[] = [];
let checks = 0;
const realFetch = globalThis.fetch;

function check(_url: unknown, init: { signal: AbortSignal }): Promise<{ status: number }> {
  checks += 1;
  const answer = answers.length > 1 ? answers.shift()! : answers[0];
  return new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
    if (answer === 'ok') resolve({ status: 204 });
    else if (answer === 'fails') reject(new TypeError('Network request failed'));
    else if (typeof answer === 'object') setTimeout(() => resolve({ status: 204 }), answer.after);
  });
}

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
/** The system reports a change of connection. */
async function connection(next: Record<string, unknown>) {
  mockPhone.connection = next;
  [...mockPhone.onConnection].forEach((l) => l(next));
  await pass(0);
}
async function app(state: 'active' | 'inactive' | 'background') {
  mockPhone.appState = state;
  mockPhone.onAppState?.(state);
  await pass(0);
}

/** Every word the app heard, and how often it was told the connection is back. */
let said: boolean[];
let back: number;
let stop: () => void;
let wait: number;
async function start() {
  said = [];
  back = 0;
  const { watchConnectivity, SERVER_WAIT_MS } = require('../connectivity') as typeof import('../connectivity');
  wait = SERVER_WAIT_MS;
  stop = watchConnectivity(
    (offline) => said.push(offline),
    () => (back += 1),
  );
  await pass(100);
}
const offline = () => said[said.length - 1];

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  mockPhone.onConnection.clear();
  mockPhone.appState = 'active';
  mockPhone.connection = { type: 'wifi', isConnected: true };
  answers = ['ok'];
  checks = 0;
  globalThis.fetch = check as unknown as typeof fetch;
});

afterEach(() => {
  stop();
  jest.clearAllTimers();
  jest.useRealTimers();
  globalThis.fetch = realFetch;
});

describe('[SYNC-7] connected, and one internet check fails', () => {
  it.each<[string, Answer[], number]>([
    ['dropped', ['fails', 'ok'], 60_000],
    ['no answer in its 15 s', ['hangs', 'ok'], 75_000],
    ['dropped, and the next one slow', ['fails', { after: 4_000 }, 'ok'], 60_000],
    ['dropped twice in a row', ['fails', 'fails', 'ok'], 60_000],
  ])('%s: never offline, and it was asked again at once', async (_, meets, at) => {
    await start();
    answers = meets;
    // The next check fails at `at` (a minute on, and its 15 s when nothing answers it).
    await pass(at - 1_000);
    const before = at > 60_000 ? checks : checks + 1;
    await pass(2_000);
    expect(checks).toBeGreaterThan(before);
    await pass(60_000);
    expect(said).not.toContain(true);
    // What waited (Firestore's connection, the outbox) is told once it is well again.
    expect(back).toBe(1);
  });

  it('the app put away with a check on its way: back in front, never offline', async () => {
    await start();
    answers = ['hangs', 'ok'];
    await pass(61_000);
    await app('inactive');
    await app('background');
    // Its 15 s ran out while the app was away; it counts for nothing until the app is back.
    await pass(20_000);
    await app('active');
    await pass(60_000);
    expect(said).not.toContain(true);
  });

  it('put away after one failed: the wait starts again when it is back', async () => {
    await start();
    answers = ['fails', 'hangs'];
    await pass(62_000);
    await app('background');
    await pass(30_000);
    expect(offline()).toBe(false);
    answers = ['hangs'];
    await app('active');
    await pass(wait - 500);
    expect(offline()).toBe(false);
    await pass(1_000);
    expect(offline()).toBe(true);
  });
});

describe('really offline', () => {
  it('no connection (airplane mode): at once, and back at once', async () => {
    await start();
    await connection({ type: 'none', isConnected: false });
    expect(offline()).toBe(true);
    expect(back).toBe(0);
    await connection({ type: 'wifi', isConnected: true });
    expect(offline()).toBe(false);
    expect(back).toBe(1);
  });

  it.each<[string, Answer]>([
    ['every check fails', 'fails'],
    ['no check is answered', 'hangs'],
  ])('Wi-Fi without internet, %s: offline after 6 s, and steadily so until the internet answers', async (_, meets) => {
    answers = ['fails', meets];
    await start();
    await pass(wait - 200);
    expect(offline()).toBe(false);
    await pass(200);
    expect(offline()).toBe(true);
    said = [];
    await pass(120_000);
    expect(said).not.toContain(false);
    expect(back).toBe(0);
    answers = ['ok'];
    await pass(25_000);
    expect(offline()).toBe(false);
    expect(back).toBe(1);
  });

  it('Android: a network just joined that the system has not checked yet is not offline, one it finds no internet on is', async () => {
    mockPhone.connection = { type: 'wifi', isConnected: true, isInternetReachable: true };
    await start();
    await connection({ type: 'cellular', isConnected: true, isInternetReachable: false });
    await pass(1_500);
    await connection({ type: 'cellular', isConnected: true, isInternetReachable: true });
    await pass(20_000);
    expect(said).not.toContain(true);
    await connection({ type: 'wifi', isConnected: true, isInternetReachable: false });
    await pass(wait + 100);
    expect(offline()).toBe(true);
    // Out of airplane mode, still unchecked: it stays offline until the system has the internet.
    await connection({ type: 'none', isConnected: false, isInternetReachable: false });
    said = [];
    await connection({ type: 'wifi', isConnected: true, isInternetReachable: false });
    expect(said).not.toContain(false);
    await connection({ type: 'wifi', isConnected: true, isInternetReachable: true });
    expect(offline()).toBe(false);
  });
});
