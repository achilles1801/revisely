// Capture only (capture/ads-a, never merged): asks capture-seeder.sh (on the runner) for the simulator's status bar:
// LOOK "nosignal" (no Wi-Fi, empty signal bars) or "usual". With ASK=1 it asks; without, it sets output.statusbar to
// the look the runner last set (call it again until it is LOOK).
var FS = 'http://127.0.0.1:8080/v1/projects/demo-revisely/databases/(default)/documents/capture/';
var admin = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
if (typeof ASK !== 'undefined' && ASK === '1') {
  http.request(FS + 'statusbar-done', { method: 'DELETE', headers: admin });
  var r = http.request(FS + 'statusbar', { method: 'PATCH', headers: admin, body: JSON.stringify({ fields: { look: { stringValue: LOOK } } }) });
  if (r.status !== 200) throw new Error('statusbar: ' + r.status + ' ' + r.body);
  output.statusbar = '';
} else {
  var d = http.get(FS + 'statusbar-done', { headers: admin });
  output.statusbar = d.status === 200 && d.body.indexOf('"' + LOOK + '"') >= 0 ? LOOK : '';
}
