// Maestro runScript (runs in Maestro, on this computer): Memorization's "Collect and seal" (MEM-21, 34-memorization-collect.yaml),
// after seed-memorization-weeks.js (Majd's account as of Saturday 5 December 2026 with a heavier history). That seed has one pick;
// this adds the picks either side of it, so the cards have neighbours to swipe to: Al-Hijr (15), Al-Isra (17, the one he is
// memorizing), Al-Kahf (18), and At-Tahrim (66), memorized whole by that history.

var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

var lookup = http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', {
  headers: admin,
  body: JSON.stringify({ email: [output.email] }),
});
var users = json(lookup.body).users || [];
if (users.length !== 1) throw new Error('no account for ' + output.email + ' in the Auth emulator');
var uid = users[0].localId;

var picks = [15, 17, 18, 66];
var values = [];
for (var i = 0; i < picks.length; i++) values.push({ integerValue: String(picks[i]) });
var res = http.post(ROOT + ':commit', {
  headers: admin,
  body: JSON.stringify({
    writes: [
      {
        update: { name: 'projects/' + PROJECT + '/databases/(default)/documents/users/' + uid, fields: { memorizingPicks: { arrayValue: { values: values } } } },
        updateMask: { fieldPaths: ['memorizingPicks'] },
      },
    ],
  }),
});
if (res.status >= 300) throw new Error('seed commit failed: HTTP ' + res.status + ' ' + res.body);
console.log('seeded Collect and seal (MEM-21): picks ' + picks.join(', ') + ' for ' + output.email + ' (' + uid + ')');
