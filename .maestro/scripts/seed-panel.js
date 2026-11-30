// Throwaway: Majd's Activity page as the hierarchy mocks draw it (Sunday 29 November 2026): 451 pages memorized, 20 a day since
// 31 August but six Saturdays, today 9 of 20 from Ash-Shuraa, two takes. env CASE: main, none, many, oneday. ACCENT.
var AUTH = typeof E2E_AUTH_URL !== 'undefined' && E2E_AUTH_URL ? E2E_AUTH_URL : 'http://127.0.0.1:9099';
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
var PROJECT = 'demo-revisely';
var ROOT = FIRESTORE + '/v1/projects/' + PROJECT + '/databases/(default)/documents';
var NAME = 'projects/' + PROJECT + '/databases/(default)/documents/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
var which = typeof CASE !== 'undefined' ? CASE : 'main';
var accent = typeof ACCENT !== 'undefined' ? ACCENT : 'crimson';
var lookup = http.post(AUTH + '/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', { headers: admin, body: JSON.stringify({ email: [output.email] }) });
var uid = json(lookup.body).users[0].localId;
function fv(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Math.floor(v) === v ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Object.prototype.toString.call(v) === '[object Array]') { var a = []; for (var i = 0; i < v.length; i++) a.push(fv(v[i])); return { arrayValue: { values: a } }; }
  if (typeof v.ts === 'number' && Object.keys(v).length === 1) return { timestampValue: new Date(v.ts).toISOString() };
  var f = {}; for (var k in v) f[k] = fv(v[k]); return { mapValue: { fields: f } };
}
var writes = [];
function set(path, data) { writes.push({ update: { name: NAME + path, fields: fv(data).mapValue.fields } }); }
function merge(path, data) { var mask = []; for (var k in data) mask.push(k); writes.push({ update: { name: NAME + path, fields: fv(data).mapValue.fields }, updateMask: { fieldPaths: mask } }); }
function del(path) { writes.push({ 'delete': NAME + path }); }
var TODAY = Date.UTC(2026, 10, 29);
var DAY = 86400000;
function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
var FIRST = 154;
var MEMORIZED = 451;
function page(n) { return FIRST + ((n - FIRST) % MEMORIZED + MEMORIZED) % MEMORIZED; }
function run(from, n) { var out = []; for (var i = 0; i < n; i++) out.push(page(from + i)); return out; }
function revision(day, at, pages, assigned, minutes) {
  set('users/' + uid + '/revisions/' + day, { id: day, uid: uid, day: day, countsFor: day, occurredAt: at, source: 'session', pages: pages, skipped: [], assigned: assigned, minutes: minutes, recordings: [] });
  // Its session too: Ramadan's count and Home's read the sessions (lib/ramadanStats).
  set('users/' + uid + '/sessions/' + day, { id: day, date: day, state: pages.length >= assigned.length ? 'completed' : 'in_progress', createdAt: { ts: at }, updatedAt: { ts: at + minutes * 60000 }, completedAt: pages.length >= assigned.length ? { ts: at + minutes * 60000 } : null, durationMinutes: minutes, assignedPages: assigned, totalAssignedPages: assigned.length, pagesRevised: pages, pagesSkipped: [], weaknessUpdates: [], completionPercentage: Math.round((100 * pages.length) / assigned.length) });
}
function take(id, at, n) {
  set('users/' + uid + '/reciteTakes/' + id, { v: 1, kind: 'take', take: null, createdAt: at, rev: at, day: iso(TODAY), level: 'words', hidden: false, from: 75121, to: 75169, secs: 70, mistakes: n, tajweed: 0, unclear: 0, accuracy: 0.99, marks: [], passed: [], recordingId: null, deleted: false, updatedAt: { ts: Date.now() } });
}
var today = iso(TODAY);
if (which === 'main') {
  merge('users/' + uid, { createdAt: { ts: Date.UTC(2026, 7, 31, 18) }, previewTester: true, smartTrackingEnabled: true, hasSeenSmartTrackingPreview: true, accent: accent, dailyPageCapacity: 20 });
  for (var p = 1; p <= 604; p++) {
    if (p >= FIRST) merge('users/' + uid + '/pages/' + p, { status: 'memorized', dateMemorized: { ts: Date.UTC(2026, 7, 31, 18) }, weaknessRating: p % 32 === 0 ? 2 : 4 });
    else if (p <= 1) merge('users/' + uid + '/pages/' + p, { status: 'not_memorized', dateMemorized: null });
  }
  for (var k = 1; k <= 90; k++) {
    var d = iso(TODAY - k * DAY);
    if (new Date(TODAY - k * DAY).getUTCDay() === 6 && d < '2026-10-11') continue;
    var pages = run(483 - 20 * k, 20);
    revision(d, TODAY - k * DAY + 11.4 * 3600000, pages, pages, 42);
  }
  revision(today, TODAY + 11.5 * 3600000, run(483, 9), run(483, 20), 15);
  set('users/' + uid + '/memorizations/m-oct', { id: 'm-oct', uid: uid, day: '2026-10-01', pages: run(154, 17), minutes: null });
  take('panel-take-1', TODAY + 20 * 3600000, 1);
  take('panel-take-2', TODAY + 21 * 3600000, 0);
} else if (which === 'none') {
  del('users/' + uid + '/revisions/' + today);
  del('users/' + uid + '/sessions/' + today);
  del('users/' + uid + '/reciteTakes/panel-take-1');
  del('users/' + uid + '/reciteTakes/panel-take-2');
} else if (which === 'many') {
  revision(today, TODAY + 11.5 * 3600000, run(483, 20), run(483, 20), 41);
  set('users/' + uid + '/memorizations/m-today', { id: 'm-today', uid: uid, day: today, pages: [100, 101], minutes: null });
  set('users/' + uid + '/reads/r-today', { id: 'r-today', uid: uid, day: today, pages: [1, 2, 3], minutes: 22, occurredAt: TODAY + 13 * 3600000 });
  for (var n = 1; n <= 4; n++) take('panel-take-' + n, TODAY + (18 + n) * 3600000, n % 2);
} else if (which === 'accent') {
  merge('users/' + uid, { accent: accent });
} else if (which === 'new') {
  merge('users/' + uid, { previewTester: true, smartTrackingEnabled: true, hasSeenSmartTrackingPreview: true, accent: accent, dailyPageCapacity: 10 });
  for (var q = 582; q <= 604; q++) merge('users/' + uid + '/pages/' + q, { status: 'memorized', dateMemorized: { ts: TODAY + 15 * 3600000 } });
} else if (which === 'oneday') {
  revision(today, TODAY + 20 * 3600000, [582, 583, 584], run(582, 10), 6);
}
function pause(ms) { var until = Date.now() + ms; while (Date.now() < until) {} }
for (var c = 0; c < writes.length; c += 400) {
  var body = JSON.stringify({ writes: writes.slice(c, c + 400) });
  for (var attempt = 1; ; attempt++) {
    var commit = http.post(ROOT + ':commit', { headers: admin, body: body });
    if (commit.status < 300) break;
    if (commit.status !== 409 || attempt >= 8) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
    pause(1500 * attempt);
  }
}
console.log('seeded panel ' + which + ' ' + writes.length);
