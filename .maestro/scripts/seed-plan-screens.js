// Maestro runScript: an account of the plan screens' pictures (looks/plan-screens), by CASE, on Tuesday 3 November 2026 (the flow's
// CLOCK). Made-up plans. Writes through the Auth and Firestore emulators as their admin, as seed-surah-sets.js does.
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

// Firestore's typed JSON for a plain value.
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
/** Sets `data`'s fields on the document at `path`, leaving its other fields as they are. */
function merge(path, data) {
  var mask = [];
  for (var k in data) mask.push(k);
  writes.push({ update: { name: NAME + path, fields: fv(data).mapValue.fields }, updateMask: { fieldPaths: mask } });
}
function pad(n) {
  return n < 10 ? '0' + n : String(n);
}
function range(from, to) {
  var out = [];
  for (var p = from; p <= to; p++) out.push(p);
  return out;
}

var TODAY = '2026-11-03';
var J30 = [range(582, 590), range(591, 598), range(599, 604)];
var all = range(542, 604);
var CASES = {
  // Two surahs with the longest names, each inside another day of the plan.
  two: { memorized: all, days: J30.concat([range(542, 548).concat(range(552, 556)), range(557, 574), range(578, 581)]) },
  one: { memorized: all, days: J30.concat([range(542, 556), range(557, 574).concat(range(576, 581))]) },
  many: { memorized: all, days: J30.concat([range(542, 551)]) },
  rest: { memorized: all, days: [range(582, 590), [], range(591, 598), range(599, 604), range(542, 556), range(557, 574).concat(range(576, 581))] },
  today: { memorized: range(582, 604), days: [range(582, 584).concat(range(586, 590)), range(591, 598), range(599, 604)] },
  none: { memorized: range(582, 604), days: J30 },
  day: { memorized: all, days: J30.concat([range(542, 556), range(557, 574).concat(range(576, 581))]), item: [575] },
  juz: { memorized: range(382, 441), days: null, user: { scheduleMode: 'pages', dailyPageCapacity: 5 } },
  moved: { memorized: range(382, 441), days: null, user: { scheduleMode: 'juz', dailyJuzCount: 1, juzDays: { by: 'mushaf', since: TODAY, before: { anchor: TODAY, shift: 0 } } } },
};
var c0 = CASES[String(CASE)];
if (!c0) throw new Error('no case ' + CASE);
var has = {};
for (var m = 0; m < c0.memorized.length; m++) has[c0.memorized[m]] = true;
for (var p = 1; p <= 604; p++) {
  if (p > 1 && (p < 382 || (p > 441 && p < 542))) continue;
  var page = has[p] ? { status: 'memorized', dateMemorized: '2026-10-01T18:00:00.000Z' } : { status: 'not_memorized' };
  writes.push({ update: { name: NAME + 'users/' + uid + '/pages/' + p, fields: fv(page).mapValue.fields }, updateMask: { fieldPaths: ['status', 'dateMemorized', 'verses'] } });
}
var plan = null;
if (c0.days) {
  plan = { days: [], cycleStartDate: TODAY, direction: 'forward' };
  for (var d = 0; d < c0.days.length; d++) plan.days.push({ pages: c0.days[d] });
}
var fields = { customPlan: plan, carryOver: null, scheduleAnchorDate: TODAY, scheduleShiftPages: 0 };
for (var u in c0.user || {}) fields[u] = c0.user[u];
merge('users/' + uid, fields);
if (c0.item) {
  var item = { id: TODAY, uid: uid, day: TODAY, occurredAt: Date.parse(TODAY + 'T18:00:00.000Z'), pages: c0.item, source: 'manual', minutes: null, recordings: [] };
  writes.push({ update: { name: NAME + 'users/' + uid + '/memorizations/' + TODAY, fields: fv(item).mapValue.fields } });
}

function pause(ms) {
  var until = Date.now() + ms;
  while (Date.now() < until) {
    /* waiting */
  }
}
// The app may still be making the account (seed-young.js says why): until its 604 pages are there.
function pagesOnServer() {
  var count = 0;
  var token = '';
  do {
    var res = http.get(ROOT + '/users/' + uid + '/pages?pageSize=300&mask.fieldPaths=status' + (token ? '&pageToken=' + encodeURIComponent(token) : ''), { headers: admin });
    if (res.status >= 300) throw new Error('could not list the pages: HTTP ' + res.status + ' ' + res.body);
    var body = json(res.body);
    count += (body.documents || []).length;
    token = body.nextPageToken || '';
  } while (token);
  return count;
}
for (var waited = 0; pagesOnServer() < 604; waited += 2000) {
  if (waited >= 90000) throw new Error('the account has not its 604 pages on the server after 90 s');
  pause(2000);
}
for (var c = 0; c < writes.length; c += 400) {
  var body = JSON.stringify({ writes: writes.slice(c, c + 400) });
  for (var attempt = 1; ; attempt++) {
    var commit = http.post(ROOT + ':commit', { headers: admin, body: body });
    if (commit.status < 300) break;
    if (commit.status !== 409 || attempt >= 8) throw new Error('seed commit failed: HTTP ' + commit.status + ' ' + commit.body);
    pause(1500 * attempt);
  }
}
console.log('seeded plan screens: ' + CASE + ' for ' + output.email);
