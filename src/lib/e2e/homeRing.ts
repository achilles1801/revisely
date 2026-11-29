// E2E builds only: Home's ring (HOME-10), which is Revisely Dev's until it ships, with Home v3 (which it needs): the beginner's
// Home is drawn with it (BEGIN-2 to BEGIN-6, 27-learn-new-surahs.yaml). 23-journal-design, 25-beginner-picker and the rest
// keep today's post, as before. Set before Home v3's link (it redraws Home), which the ring reads as Home draws.
//
//   revisely://e2e/home-ring?on=1

let on = false;

export function handleHomeRingLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/home-ring\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] home-ring ${on ? 'on' : 'off'}`);
  return true;
}

export function e2eHomeRingOn(): boolean {
  return on;
}
