// Every file that keeps something on the phone is on the list that says what becomes of it when the account signs out and when it is
// deleted (tests/scenarios/fixtures/accountKeys): a new one is decided there, with why, not found years later.
import * as fs from 'fs';
import * as path from 'path';
import { ACCOUNT_KEYS, PHONE_FILES } from '../../../tests/scenarios/fixtures/accountKeys';

const ROOT = path.resolve(__dirname, '../../..');
function files(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const at = `${dir}/${e.name}`;
    if (e.isDirectory()) return /^(__tests__|__perf__|__mocks__)$/.test(e.name) || at === 'src/lib/e2e' ? [] : files(at);
    return /\.tsx?$/.test(e.name) ? [at] : [];
  });
}
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const keepers = files('src').filter((f) => /@react-native-async-storage\/async-storage/.test(read(f)));

it('every file that uses AsyncStorage is listed: for an account, or only the phone’s own', () => {
  const listed = new Set([...ACCOUNT_KEYS.map((k) => k.file), ...PHONE_FILES]);
  expect(keepers.length).toBeGreaterThan(50);
  expect(keepers.filter((f) => !listed.has(f))).toEqual([]);
  expect(PHONE_FILES.filter((f) => !keepers.includes(f))).toEqual([]);
});

it('a file that only keeps the phone’s own builds no key from an account', () => {
  const ofAccount = PHONE_FILES.filter((f) => /['"`]@?[a-z_]*(revisely|revo)[^'"`\n]*\$\{(uid|owner|account|user)/i.test(read(f)));
  expect(ofAccount).toEqual([]);
});

it.each(ACCOUNT_KEYS.map((k) => [k.key('<uid>'), k] as const))('%s: its file says so, and why it stays is said', (_, k) => {
  expect(read(k.file)).toContain(k.source);
  expect(k.why).not.toBe('');
});

it('every key an account’s file builds is listed', () => {
  const built = [...new Set(ACCOUNT_KEYS.map((k) => k.file))].flatMap((f) =>
    [...read(f).matchAll(/[`'"](@(?:revisely|revo)_[^`'"\n]*)[`'"]/g)].map((m) => `${f} ${m[1]}`),
  );
  const said = new Set(ACCOUNT_KEYS.map((k) => `${k.file} ${k.source}`));
  // Named in words, and the seconds not yet counted for any account.
  const others = built.filter((b) => !said.has(b) && !/<uid>/.test(b) && !b.endsWith('@revisely_usage_pending_seconds'));
  expect(others).toEqual([]);
});
