// Maestro runScript: puts the flow's new account (Juz 30 and Al-Fatihah's page, onboarded on today's path) on the
// beginner path (PATH-1) with every surah of the path but An-Naba memorized: page 582 (An-Naba 1–30) isn't. Its Home is a
// beginner's with Learn next An-Naba, "37 of 38 learned" (BEGIN-6). Run again, it puts the account back there: whatever
// Learn and Learn new surahs did in between (BEGIN-10, BEGIN-11) is undone. With env BESIDES, Al-Baqarah (pages 2–49) is
// memorized too: far more outside the path than it holds, so Home is today's (BEGIN-10). Written through the Auth and Firestore
// emulators as their admin, as seed-memorized-picker.js does. The account is output.email (signup.yaml).

var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'projects/' + PROJECT + '/databases/(default)/documents/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

var lookup = http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', {
  headers: admin,
  body: JSON.stringify({ email: [output.email] }),
});
var users = json(lookup.body).users || [];
if (users.length !== 1) throw new Error('no account for ' + output.email + ' in the Auth emulator');
var uid = users[0].localId;

var besides = [];
if (typeof BESIDES !== 'undefined' && BESIDES) {
  for (var page = 2; page <= 49; page++) {
    besides.push({
      update: {
        name: NAME + 'users/' + uid + '/pages/' + page,
        fields: { status: { stringValue: 'memorized' }, dateMemorized: { timestampValue: '2026-01-01T12:00:00.000Z' } },
      },
      updateMask: { fieldPaths: ['status', 'dateMemorized'] },
    });
  }
}

var body = JSON.stringify({
  writes: besides.concat([
    {
      // The beginner path, its Home left to the path (a field in the mask but not in the fields is deleted).
      update: { name: NAME + 'users/' + uid, fields: { path: { stringValue: 'beginner' } } },
      updateMask: { fieldPaths: ['path', 'beginnerHome'] },
    },
    {
      // An-Naba 1–30 (page 582) not memorized.
      update: {
        name: NAME + 'users/' + uid + '/pages/582',
        fields: { status: { stringValue: 'not_memorized' }, dateMemorized: { nullValue: null } },
      },
      updateMask: { fieldPaths: ['status', 'dateMemorized', 'verses'] },
    },
  ]),
});
var commit = http.post(ROOT + ':commit', { headers: admin, body: body });
if (commit.status >= 300) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
console.log('seeded the beginner path, all of it but An-Naba' + (besides.length ? ', and Al-Baqarah' : '') + ', for ' + output.email);
