// E2E builds only: one clock on screen as Revisely Dev has it (SESS-15, lib/release/oneClock), until it ships. Flows that
// time a recording as the App Store app does (13-sitting-memorized) leave it off.
//
//   revisely://e2e/one-clock?on=1

let on = false;

export function handleOneClockLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/one-clock\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] one-clock ${on ? 'on' : 'off'}`);
  return true;
}

export function e2eOneClockOn(): boolean {
  return on;
}
