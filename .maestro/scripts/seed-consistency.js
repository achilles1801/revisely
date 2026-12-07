// Maestro runScript (runs in Maestro, on this computer): a revision history for Consistency's "Week rings" (ACT-70,
// 36-consistency-rings.yaml), as of Saturday 5 December 2026 (the flow's CLOCK): juz 30's first five pages revised on these days,
// through the Firestore emulator as its admin ("Bearer owner"), as seed-surah-sets.js does. Four days the week of 25 October (the
// first on Monday 26), five the week of 1 November, three the week after, a week with nothing, four the week of 22 November, and every
// day this week up to today: six days in a row, most weeks 3 days.

var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'projects/' + PROJECT + '/databases/(default)/documents/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
var DAYS = [
  '2026-10-26', '2026-10-27', '2026-10-29', '2026-10-31',
  '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06',
  '2026-11-09', '2026-11-10', '2026-11-11',
  '2026-11-23', '2026-11-24', '2026-11-26', '2026-11-28',
  '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05',
];
var PAGES = [582, 583, 584, 585, 586];

var users = json(
  http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', { headers: admin, body: JSON.stringify({ email: [output.email] }) }).body,
).users || [];
if (users.length !== 1) throw new Error('no account for ' + output.email + ' in the Auth emulator');
var uid = users[0].localId;

function fv(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Math.floor(v) === v ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Object.prototype.toString.call(v) === '[object Array]') {
    var values = [];
    for (var i = 0; i < v.length; i++) values.push(fv(v[i]));
    return { arrayValue: { values: values } };
  }
  var fields = {};
  for (var k in v) fields[k] = fv(v[k]);
  return { mapValue: { fields: fields } };
}

var writes = [];
for (var d = 0; d < DAYS.length; d++) {
  var day = DAYS[d];
  var item = { id: day, uid: uid, day: day, countsFor: day, occurredAt: Date.parse(day + 'T18:00:00.000Z'), source: 'session', pages: PAGES, skipped: [], assigned: PAGES, minutes: 12, recordings: [] };
  writes.push({ update: { name: NAME + 'users/' + uid + '/revisions/' + day, fields: fv(item).mapValue.fields } });
}
for (var p = 582; p <= 604; p++) {
  writes.push({ update: { name: NAME + 'users/' + uid + '/pages/' + p, fields: fv({ status: 'memorized', dateMemorized: '2026-10-25T18:00:00.000Z' }).mapValue.fields }, updateMask: { fieldPaths: ['status', 'dateMemorized'] } });
}
writes.push({ update: { name: NAME + 'users/' + uid, fields: fv({ previewTester: true, dailyPageCapacity: 5 }).mapValue.fields }, updateMask: { fieldPaths: ['previewTester', 'dailyPageCapacity'] } });

function pause(ms) {
  var until = Date.now() + ms;
  while (Date.now() < until) {
    /* waiting */
  }
}
var body = JSON.stringify({ writes: writes });
for (var attempt = 1; ; attempt++) {
  var commit = http.post(ROOT + ':commit', { headers: admin, body: body });
  if (commit.status < 300) break;
  if (commit.status !== 409 || attempt >= 8) throw new Error('commit failed: HTTP ' + commit.status + ' ' + commit.body);
  pause(1500 * attempt);
}
console.log('revised on ' + DAYS.length + ' days for ' + output.email);
