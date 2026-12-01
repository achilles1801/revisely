// Whether Auth still knows an account, asked without touching the sign-in (ACCOUNT-9, lib/userDoc).
//
// Not `user.reload()`: the SDK gives a deleted account (USER_NOT_FOUND) and a sign-in that is no longer good
// (TOKEN_EXPIRED: a password changed elsewhere) one code, and signs the phone out on both. Here only Auth's own
// "no such user" is 'gone', and nothing is signed out whatever the answer. Anything else that isn't the account is
// 'unknown': no connection, slow, failing, too many requests, App Check, a sign-in no longer good, a disabled
// account, an answer that can't be read.
import { withTimeLimit } from './timeLimit';

export type AuthAnswer = 'there' | 'gone' | 'unknown';

/** How long one ask may take. */
export const ASK_AUTH_TIMEOUT_MS = 5_000;

interface AskedUser {
  uid: string;
  getIdToken(): Promise<string>;
}
interface AskedAuth {
  config: { apiKey: string };
  emulatorConfig: { protocol: string; host: string; port: number | null } | null;
}

export async function askAuth(user: AskedUser, auth: AskedAuth): Promise<AuthAnswer> {
  try {
    return await withTimeLimit(lookUp(user, auth), ASK_AUTH_TIMEOUT_MS);
  } catch {
    return 'unknown';
  }
}

async function lookUp(user: AskedUser, { config, emulatorConfig: emulator }: AskedAuth): Promise<AuthAnswer> {
  const idToken = await user.getIdToken();
  const host = emulator
    ? `${emulator.protocol}://${emulator.host}:${emulator.port}/identitytoolkit.googleapis.com`
    : 'https://identitytoolkit.googleapis.com';
  const res = await fetch(`${host}/v1/accounts:lookup?key=${config.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const answer = (await res.json()) as { users?: { localId?: string }[]; error?: { message?: unknown } } | null;
  if (res.ok) return answer?.users?.some((u) => u.localId === user.uid) ? 'there' : 'unknown';
  const message = answer?.error?.message;
  return typeof message === 'string' && /^USER_NOT_FOUND\b/.test(message) ? 'gone' : 'unknown';
}
