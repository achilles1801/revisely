// Capture only (capture/site-media-105): sets the account's accent (ACCENT: indigo, crimson or jade) on output.email's
// user document in the Firestore emulator, as Settings → Appearance → Accent would.
var PROJECT = 'demo-revisely';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
var lookup = http.post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/' + PROJECT + '/accounts:lookup', {
  headers: admin, body: JSON.stringify({ email: [output.email] }),
});
var uid = json(lookup.body).users[0].localId;
var r = http.request('http://127.0.0.1:8080/v1/projects/' + PROJECT + '/databases/(default)/documents/users/' + uid + '?updateMask.fieldPaths=accent', {
  method: 'PATCH', headers: admin, body: JSON.stringify({ fields: { accent: { stringValue: ACCENT } } }),
});
if (r.status !== 200) throw new Error('accent: ' + r.status + ' ' + r.body);
