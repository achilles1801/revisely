// ACCOUNT-9: only Auth's own "no such user" is an account that was deleted. Everything else leaves the account alone.
const mockCapture = jest.fn();
jest.mock('@sentry/react-native', () => ({ captureMessage: (...args: unknown[]) => mockCapture(...args) }));
jest.mock('../variant', () => ({ isDevVariant: () => true }));

import { APP_CHECK_TIMEOUT_MS, ASK_AUTH_TIMEOUT_MS, askAuth as ask, reportMadeUnsure } from '../askAuth';

const user = { uid: 'u1', getIdToken: jest.fn(async () => 'token') };
const auth = { config: { apiKey: 'k' }, emulatorConfig: null };
const appCheck = jest.fn(async (): Promise<string | null> => 'app-check');
const askAuth: (u: typeof user, a: Parameters<typeof ask>[1]) => ReturnType<typeof ask> = (u, a) => ask(u, a, appCheck);
const answer = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => (body instanceof Error ? Promise.reject(body) : body) }) as Response;
const error = (status: number, message: string) => answer(status, { error: { code: status, message } });

const real = global.fetch;
let asked: jest.Mock;
beforeEach(() => {
  asked = jest.fn();
  global.fetch = asked as unknown as typeof fetch;
  user.getIdToken.mockReset().mockImplementation(async () => 'token');
  appCheck.mockReset().mockImplementation(async () => 'app-check');
  mockCapture.mockClear();
});
afterEach(() => {
  global.fetch = real;
  jest.useRealTimers();
});

it('asks Auth itself with the sign-in the phone has, and the emulator where there is one', async () => {
  asked.mockResolvedValue(answer(200, { users: [{ localId: 'u1' }] }));
  expect(await askAuth(user, auth)).toBe('there');
  expect(asked).toHaveBeenLastCalledWith(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=k',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ idToken: 'token' }) }),
  );
  // The token it has: never a new one, which could sign the phone out.
  expect(user.getIdToken).toHaveBeenCalledWith();
  await askAuth(user, { ...auth, emulatorConfig: { protocol: 'http', host: '127.0.0.1', port: 9099 } });
  expect(asked.mock.lastCall[0]).toBe('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=k');
});

it.each([['USER_NOT_FOUND'], ['USER_NOT_FOUND : There is no user record corresponding to this identifier.']])('%s: gone', async (message) => {
  asked.mockResolvedValue(error(400, message));
  expect(await askAuth(user, auth)).toBe('gone');
});

it.each<[string, () => unknown]>([
  ['a sign-in no longer good (a password changed elsewhere)', () => error(400, 'TOKEN_EXPIRED')],
  ['a token Auth cannot read', () => error(400, 'INVALID_ID_TOKEN')],
  ['a disabled account', () => error(400, 'USER_DISABLED')],
  ['App Check refusing', () => error(401, 'Firebase App Check token is invalid.')],
  ['too many requests', () => error(429, 'TOO_MANY_ATTEMPTS_TRY_LATER : Try again later.')],
  ['a quota spent', () => error(400, 'QUOTA_EXCEEDED : Exceeded quota for getting account information.')],
  ['a key refused', () => error(403, 'Requests from this client are blocked.')],
  ['Auth failing', () => error(503, 'UNAVAILABLE')],
  ['an error that only mentions it', () => error(400, 'SOMETHING USER_NOT_FOUND')],
  ['a page that is not JSON', () => answer(502, new SyntaxError('Unexpected token <'))],
  ['an answer with nothing in it', () => answer(200, null)],
  ['an answer with no user', () => answer(200, {})],
  ["another account's answer", () => answer(200, { users: [{ localId: 'u2' }] })],
  ['an error with no message', () => answer(400, { error: {} })],
  ['no connection', () => Promise.reject(new TypeError('Network request failed'))],
])('%s: unknown', async (_, reply) => {
  asked.mockImplementation(async () => reply());
  expect(await askAuth(user, auth)).toBe('unknown');
});

it('slow: unknown, after 5 seconds', async () => {
  jest.useFakeTimers();
  asked.mockReturnValue(new Promise(() => undefined));
  const out = askAuth(user, auth);
  await jest.advanceTimersByTimeAsync(ASK_AUTH_TIMEOUT_MS);
  expect(await out).toBe('unknown');
  expect(ASK_AUTH_TIMEOUT_MS).toBe(5_000);
});

it('no token to ask with: unknown, and Auth is not asked', async () => {
  user.getIdToken.mockRejectedValue(new Error('auth/network-request-failed'));
  expect(await askAuth(user, auth)).toBe('unknown');
  expect(asked).not.toHaveBeenCalled();
});

describe("App Check's token goes with it where there is one", () => {
  const headers = () => (asked.mock.lastCall[1] as { headers: Record<string, string> }).headers;
  beforeEach(() => asked.mockResolvedValue(answer(200, { users: [{ localId: 'u1' }] })));

  it('as the header the SDK uses', async () => {
    expect(await askAuth(user, auth)).toBe('there');
    expect(headers()).toEqual({ 'Content-Type': 'application/json', 'X-Firebase-AppCheck': 'app-check' });
  });

  it.each<[string, () => Promise<string | null>]>([
    ['there is none', async () => null],
    ['it fails', () => Promise.reject(new Error('App Attest failed'))],
  ])('%s: asked without', async (_, token) => {
    appCheck.mockImplementation(token);
    expect(await askAuth(user, auth)).toBe('there');
    expect(headers()).toEqual({ 'Content-Type': 'application/json' });
  });

  it('it never comes: asked without, after 2 of the 5 seconds', async () => {
    jest.useFakeTimers();
    appCheck.mockReturnValue(new Promise(() => undefined));
    const out = askAuth(user, auth);
    await jest.advanceTimersByTimeAsync(APP_CHECK_TIMEOUT_MS - 1);
    expect(asked).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(await out).toBe('there');
    expect(headers()).toEqual({ 'Content-Type': 'application/json' });
    expect(APP_CHECK_TIMEOUT_MS).toBeLessThan(ASK_AUTH_TIMEOUT_MS);
  });
});

describe('a document made with no answer is seen in Sentry: what kind it was, and nothing of the account', () => {
  const told = async (reply: () => unknown, token: string | null = 'app-check') => {
    asked.mockImplementation(async () => reply());
    appCheck.mockImplementation(async () => token);
    await askAuth(user, auth);
    reportMadeUnsure();
    const [message, options] = mockCapture.mock.lastCall;
    expect(message).toBe('An account document is made again without an answer from Auth');
    expect(Object.keys(options).sort()).toEqual(['level', 'tags']);
    expect(options.level).toBe('warning');
    expect(JSON.stringify(options)).not.toMatch(/u1|token"|app-check|SECRET/);
    return options.tags;
  };

  it.each<[string, () => unknown, string | null, object]>([
    ['App Check enforced and refusing', () => error(401, 'SECRET text'), 'app-check', { account_made_unsure: 'answered 401', app_check: 'sent' }],
    ['a bare lookup refused', () => error(401, 'SECRET text'), null, { account_made_unsure: 'answered 401', app_check: 'none' }],
    ['Auth failing', () => error(503, 'UNAVAILABLE'), 'app-check', { account_made_unsure: 'answered 503', app_check: 'sent' }],
    ['no connection', () => Promise.reject(new TypeError('SECRET host')), 'app-check', { account_made_unsure: 'slow or no connection', app_check: 'sent' }],
  ])('%s', async (_, reply, token, tags) => {
    expect(await told(reply, token)).toEqual({ ...tags, app_variant: 'dev' });
  });
});
