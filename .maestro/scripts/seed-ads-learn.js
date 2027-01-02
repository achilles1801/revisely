// Capture only (capture/ads-c, never merged): the ads' Learn film. Puts the flow's new account (Juz 30 and Al-Fatihah's
// page, onboarded on today's path) on the beginner path (PATH-1) knowing Al-Fatihah and An-Nas back to Al-Kafirun, so
// Learn next is Al-Kawthar, three ayahs (BEGIN-6): "7 of 38 learned". As seed-learn.js, through the Auth and Firestore
// emulators as their admin. The account is output.email (signup.yaml).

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

// A page's memorization: all of it or none of it (MEM-1).
function page(number, status) {
  var fields = { status: { stringValue: status }, dateMemorized: { timestampValue: '2026-01-01T12:00:00.000Z' } };
  if (status === 'not_memorized') fields.dateMemorized = { nullValue: null };
  return {
    update: { name: NAME + 'users/' + uid + '/pages/' + number, fields: fields },
    updateMask: { fieldPaths: ['status', 'dateMemorized', 'verses'] },
  };
}

var writes = [
  {
    // The beginner path, its Home left to the path (a field in the mask but not in the fields is deleted).
    update: { name: NAME + 'users/' + uid, fields: { path: { stringValue: 'beginner' } } },
    updateMask: { fieldPaths: ['path', 'beginnerHome'] },
  },
];
// Juz 30 but its last two pages: not memorized. Page 603 is Al-Kafirun, An-Nasr and Al-Masad; page 604 is Al-Ikhlas,
// Al-Falaq and An-Nas. Page 602 (Quraysh, Al-Ma'un, Al-Kawthar) is the next to learn.
for (var n = 582; n <= 602; n++) writes.push(page(n, 'not_memorized'));
writes.push(page(603, 'memorized'));
writes.push(page(604, 'memorized'));

var commit = http.post(ROOT + ':commit', { headers: admin, body: JSON.stringify({ writes: writes }) });
if (commit.status >= 300) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
console.log('seeded the beginner path with Al-Kawthar to learn next, for ' + output.email);
