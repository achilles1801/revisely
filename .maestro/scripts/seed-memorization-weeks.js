// Maestro runScript (runs in Maestro, on this computer): Memorization's version B (MEM-20, 34-memorization-weeks.yaml), on Majd's
// account as it was on Saturday 5 December 2026 (the flow's CLOCK), with a heavier history before it. Writes through the Auth and
// Firestore emulators as their admin ("Bearer owner"), as seed-surah-sets.js does. 102 whole pages: Juz 17, 29 and 30 (sealed and
// shown before), Juz 27 and 28 all but their last page, Al-Fatihah; Al-Isra (17) the surah he is memorizing, its first five ayahs
// marked on Friday 4 December (page 282 holds 17:1–7: src/data/pageVerses.json). Before it: three days the week of 22 November, two
// weeks with nothing (8 to 21 November), five days the week of 1 November, two the week before. A goal of 3 ayahs a day, for the
// streak by this week's name.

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
var ISRA = [17001, 17002, 17003, 17004, 17005];
var items = [
  { day: '2026-09-01', pages: [1] },
  { day: '2026-09-15', pages: range(322, 341) },
  { day: '2026-09-20', pages: range(522, 537) },
  { day: '2026-10-01', pages: range(582, 604) },
  { day: '2026-10-12', pages: range(562, 581) },
  { day: '2026-10-20', pages: range(542, 553) },
  { day: '2026-10-27', pages: [554] },
  { day: '2026-10-29', pages: [555] },
  { day: '2026-11-02', pages: [556] },
  { day: '2026-11-03', pages: [557] },
  { day: '2026-11-04', pages: [558] },
  { day: '2026-11-05', pages: [559] },
  { day: '2026-11-06', pages: [560] },
  { day: '2026-11-23', pages: [538] },
  { day: '2026-11-24', pages: [539] },
  { day: '2026-11-26', pages: [540] },
  { day: '2026-12-04', pages: [282], verses: ISRA },
];
var listed = json(http.get(ROOT + '/users/' + uid + '/memorizations?pageSize=300&mask.fieldPaths=day', { headers: admin }).body).documents || [];
var keep = {};
for (var i = 0; i < items.length; i++) keep[items[i].day] = true;
for (var l = 0; l < listed.length; l++) {
  var id = listed[l].name.split('/').pop();
  if (!keep[id]) writes.push({ delete: listed[l].name });
}
for (var t = 0; t < items.length; t++) {
  var it = items[t];
  var item = { id: it.day, uid: uid, day: it.day, occurredAt: Date.parse(it.day + 'T18:00:00.000Z'), pages: it.pages, source: 'manual', minutes: null, recordings: [] };
  if (it.verses) item.verses = it.verses;
  writes.push({ update: { name: NAME + 'users/' + uid + '/memorizations/' + it.day, fields: fv(item).mapValue.fields } });
}
var held = {};
for (var h = 0; h < items.length; h++) for (var q = 0; q < items[h].pages.length; q++) held[items[h].pages[q]] = items[h];
for (var p = 1; p <= 604; p++) {
  // A page it doesn't hold loses its date, and one memorized whole its ayahs (a field named in the mask and left out of the
  // fields). Part of a page is 'learning' with its ayahs, as the app keeps it (MEM-1).
  var page = { status: 'not_memorized' };
  if (held[p]) page = held[p].verses ? { status: 'learning', verses: held[p].verses } : { status: 'memorized', dateMemorized: held[p].day + 'T18:00:00.000Z' };
  writes.push({ update: { name: NAME + 'users/' + uid + '/pages/' + p, fields: fv(page).mapValue.fields }, updateMask: { fieldPaths: ['status', 'dateMemorized', 'verses'] } });
}
merge('users/' + uid, {
  previewTester: true,
  dailyPageCapacity: 5,
  recordingBackup: false,
  memorizingPicks: [17],
  activeSurah: 17,
  sealsSeen: [17, 29, 30],
  memorizing: { goal: { kind: 'ayahs', n: 3 }, rest: [], hidden: false, pausedOn: null, past: [] },
});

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
console.log('seeded Memorization (MEM-20): ' + items.length + ' days for ' + output.email + ' (' + uid + ')');
