// Maestro runScript: puts the flow's new account (Juz 30 and Al-Fatihah's page, onboarded on today's path) on the beginner
// path (PATH-1) with one surah to learn next (BEGIN-6). Without env LONG it knows Al-Fatihah, An-Nas and Al-Falaq, so next
// is Al-Ikhlas, the surah E2E builds have the meaning of (src/lib/e2e/demoTranslations.ts). With LONG it knows all of the
// path but Al-Bayyinah, whose ayahs are long. Written through the Auth and Firestore emulators as their admin, as
// seed-beginner.js does. The account is output.email (signup.yaml).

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
var long = typeof LONG !== 'undefined' && LONG;

function keys(sura, ayahs) {
  var out = [];
  for (var a = 1; a <= ayahs; a++) out.push({ integerValue: String(sura * 1000 + a) });
  return out;
}
// A page's memorization: all of it, none of it, or these ayahs of it (MEM-1). Ayahs not on the page mean nothing.
function page(number, status, verses) {
  var fields = { status: { stringValue: status }, dateMemorized: { timestampValue: '2026-01-01T12:00:00.000Z' } };
  if (verses) fields.verses = { arrayValue: { values: verses } };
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
for (var n = 582; n <= 603; n++) {
  // Al-Bayyinah is on pages 598 and 599, with Al-Alaq, Al-Qadr, Az-Zalzalah and Al-Adiyat.
  if (long && (n === 598 || n === 599)) {
    writes.push(page(n, 'learning', keys(96, 19).concat(keys(97, 5), keys(99, 8), keys(100, 11))));
  } else {
    writes.push(page(n, long ? 'memorized' : 'not_memorized'));
  }
}
writes.push(long ? page(604, 'memorized') : page(604, 'learning', keys(113, 5).concat(keys(114, 6))));

var commit = http.post(ROOT + ':commit', { headers: admin, body: JSON.stringify({ writes: writes }) });
if (commit.status >= 300) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
console.log('seeded the beginner path with ' + (long ? 'Al-Bayyinah' : 'Al-Ikhlas') + ' to learn next, for ' + output.email);
