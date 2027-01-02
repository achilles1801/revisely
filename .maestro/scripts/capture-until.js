// Capture only (capture/ads-a-lead, never merged): waits until MS milliseconds after capture-t0.js ran, without looking
// at the screen (as capture-hold.js). If that moment has passed, it returns at once.
var until = Number(output.captureT0) + Number(MS);
while (Date.now() < until) {
  /* waiting */
}
