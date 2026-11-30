// Capture-only: the text size the runner's shell gives the simulator (ios-size-watch.sh).
var FIRESTORE = typeof E2E_FIRESTORE_URL !== 'undefined' && E2E_FIRESTORE_URL ? E2E_FIRESTORE_URL : 'http://127.0.0.1:8080';
http.request(FIRESTORE + '/v1/projects/demo-revisely/databases/(default)/documents/e2e/scale', {
  method: 'PATCH',
  headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ fields: { scale: { stringValue: String(SCALE) } } }),
});
