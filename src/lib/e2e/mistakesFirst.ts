// E2E builds only: takes shown by their mistakes as Revisely Dev has them (RECITE-40, lib/reciteCheck/settings'
// takesByMistakes), until they ship. Flows that check the store app's percentage leave it off.
//
//   revisely://e2e/mistakes-first?on=1

let on = false;

export function handleMistakesFirstLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/mistakes-first\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] mistakes-first ${on ? 'on' : 'off'}`);
  return true;
}

export function e2eMistakesFirstOn(): boolean {
  return on;
}
