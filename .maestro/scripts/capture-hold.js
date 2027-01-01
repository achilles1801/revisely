// Capture only (capture/ads-2027-01, never merged): waits MS milliseconds without looking at the screen, so the app
// draws undisturbed while a film is recorded (a wait on an element asks the app for its views again and again).
var until = Date.now() + Number(MS);
while (Date.now() < until) {
  /* waiting */
}
