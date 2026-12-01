// Whether Auth still knows an account, asked without touching the sign-in (ACCOUNT-9, lib/userDoc).
//
// Not `user.reload()`: the SDK gives a deleted account (USER_NOT_FOUND) and a sign-in that is no longer good
// (TOKEN_EXPIRED: a password changed elsewhere) one code, and signs the phone out on both. Here only Auth's own
// "no such user" is 'gone', and nothing is signed out whatever the answer. Anything else that isn't the account is
// 'unknown': no connection, slow, failing, too many requests, App Check, a sign-in no longer good, a disabled
// account, an answer that can't be read.
//
// With the App Check token where there is one: should App Check ever be enforced for Authentication, a bare lookup
// would be refused every time, every answer would be 'unknown', and this would be off with nothing to show for it.
// For the same reason a document made with no answer tells Sentry so (`reportMadeUnsure`).
import * as Sentry from '@sentry/react-native';
import { withTimeLimit } from './timeLimit';
import { isDevVariant } from './variant';

export type AuthAnswer = 'there' | 'gone' | 'unknown';

/** How long one ask may take. */
export const ASK_AUTH_TIMEOUT_MS = 5_000;
/** How much of it may go on App Check's token. Without one it is asked bare. */
export const APP_CHECK_TIMEOUT_MS = 2_000;

interface AskedUser {
  uid: string;
  getIdToken(): Promise<string>;
}
interface AskedAuth {
  config: { apiKey: string };
  emulatorConfig: { protocol: string; host: string; port: number | null } | null;
}

/** The last 'unknown', for the report: what kind it was, and whether App Check's token went with it. Nothing of the account. */
let unknown = { why: 'not asked', appCheck: false };

export async function askAuth(
  user: AskedUser,
  auth: AskedAuth,
  appCheckToken: () => Promise<string | null>,
): Promise<AuthAnswer> {
  unknown = { why: 'slow or no connection', appCheck: false };
  try {
    return await withTimeLimit(lookUp(user, auth, appCheckToken), ASK_AUTH_TIMEOUT_MS);
  } catch {
    return 'unknown';
  }
}

async function lookUp(
  user: AskedUser,
  { config, emulatorConfig: emulator }: AskedAuth,
  appCheckToken: () => Promise<string | null>,
): Promise<AuthAnswer> {
  const [idToken, appCheck] = await Promise.all([
    user.getIdToken(),
    withTimeLimit(appCheckToken(), APP_CHECK_TIMEOUT_MS).catch(() => null),
  ]);
  unknown.appCheck = !!appCheck;
  const host = emulator
    ? `${emulator.protocol}://${emulator.host}:${emulator.port}/identitytoolkit.googleapis.com`
    : 'https://identitytoolkit.googleapis.com';
  const res = await fetch(`${host}/v1/accounts:lookup?key=${config.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(appCheck ? { 'X-Firebase-AppCheck': appCheck } : {}) },
    body: JSON.stringify({ idToken }),
  });
  unknown.why = `answered ${res.status}`;
  const answer = (await res.json()) as { users?: { localId?: string }[]; error?: { message?: unknown } } | null;
  if (res.ok) return answer?.users?.some((u) => u.localId === user.uid) ? 'there' : 'unknown';
  const message = answer?.error?.message;
  return typeof message === 'string' && /^USER_NOT_FOUND\b/.test(message) ? 'gone' : 'unknown';
}

/** Auth gave no answer three times, so the document is made as it was before Auth was asked: one warning, no account details. */
export function reportMadeUnsure(): void {
  Sentry.captureMessage('An account document is made again without an answer from Auth', {
    level: 'warning',
    tags: {
      account_made_unsure: unknown.why,
      app_check: unknown.appCheck ? 'sent' : 'none',
      app_variant: isDevVariant() ? 'dev' : 'store',
    },
  });
}
