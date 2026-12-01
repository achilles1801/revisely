// ACCOUNT-9: only Auth's own "no such user" is an account that was deleted. Everything else leaves the account alone.
import { ASK_AUTH_TIMEOUT_MS, askAuth } from '../askAuth';

const user = { uid: 'u1', getIdToken: jest.fn(async () => 'token') };
const auth = { config: { apiKey: 'k' }, emulatorConfig: null };
const answer = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => (body instanceof Error ? Promise.reject(body) : body) }) as Response;
const error = (status: number, message: string) => answer(status, { error: { code: status, message } });

const real = global.fetch;
let asked: jest.Mock;
beforeEach(() => {
  asked = jest.fn();
  global.fetch = asked as unknown as typeof fetch;
  user.getIdToken.mockReset().mockImplementation(async () => 'token');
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
