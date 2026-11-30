// Throwaway: a half-year of revisions with gaps, for Gaps' page: in the last 90 days (to Tue 3 November 2026) every Friday missed,
// three of them gaps (one of four days); in the 90 before, more and longer gaps, one of 17 days.
var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'projects/' + PROJECT + '/databases/(default)/documents/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
var lookup = http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', { headers: admin, body: JSON.stringify({ email: [output.email] }) });
var uid = json(lookup.body).users[0].localId;
function fv(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Math.floor(v) === v ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Object.prototype.toString.call(v) === '[object Array]') { var a = []; for (var i = 0; i < v.length; i++) a.push(fv(v[i])); return { arrayValue: { values: a } }; }
  if (typeof v.ts === 'number') return { timestampValue: new Date(v.ts).toISOString() };
  var f = {}; for (var k in v) f[k] = fv(v[k]); return { mapValue: { fields: f } };
}
var writes = [];
writes.push({ update: { name: NAME + 'users/' + uid, fields: { createdAt: fv({ ts: Date.UTC(2026, 2, 1, 18) }), previewTester: fv(true), smartTrackingEnabled: fv(true) } }, updateMask: { fieldPaths: ['createdAt', 'previewTester', 'smartTrackingEnabled'] } });
var TODAY = Date.UTC(2026, 10, 3);
var DAY = 86400000;
function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
var off = {};
function missing(from, n) { var m = Date.parse(from + 'T00:00:00Z'); for (var i = 0; i < n; i++) off[iso(m + i * DAY)] = true; }
for (var k = 1; k < 90; k++) if (new Date(TODAY - k * DAY).getUTCDay() === 5) off[iso(TODAY - k * DAY)] = true;
missing('2026-08-28', 2); missing('2026-09-18', 4); missing('2026-10-16', 2);
missing('2026-05-20', 17);
for (var w = 0; w < 6; w++) missing(iso(Date.UTC(2026, 5, 12) + w * 9 * DAY), 3);
for (var d = 0; d < 240; d++) {
  var day = iso(TODAY - d * DAY);
  if (off[day]) continue;
  var f = { id: day, uid: uid, day: day, countsFor: day, occurredAt: TODAY - d * DAY + 15 * 3600000, source: 'session', pages: [582, 583, 584], skipped: [], assigned: [582, 583, 584], minutes: 9, recordings: [] };
  var fields = {}; for (var key in f) fields[key] = fv(f[key]);
  writes.push({ update: { name: NAME + 'users/' + uid + '/revisions/' + day, fields: fields } });
}
function pause(ms) { var until = Date.now() + ms; while (Date.now() < until) {} }
pause(15000);
for (var c = 0; c < writes.length; c += 400) {
  var body = JSON.stringify({ writes: writes.slice(c, c + 400) });
  for (var attempt = 1; ; attempt++) {
    var commit = http.post(ROOT + ':commit', { headers: admin, body: body });
    if (commit.status < 300) break;
    if (commit.status !== 409 || attempt >= 8) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
    pause(1500 * attempt);
  }
}
console.log('seeded gaps ' + writes.length);
