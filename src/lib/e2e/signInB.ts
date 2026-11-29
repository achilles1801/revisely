// E2E builds only: sign-in B (AUTH-3 to AUTH-5), which is Revisely Dev's until it ships. 27-sign-in-b.yaml turns it on;
// every other flow signs up on today's screen.
//
//   revisely://e2e/sign-in-b?on=1

let on = false;
const listeners = new Set<() => void>();

export function handleSignInBLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/sign-in-b\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] sign-in-b ${on ? 'on' : 'off'}`);
  listeners.forEach((l) => l());
  return true;
}

export function e2eSignInBOn(): boolean {
  return on;
}

/** The signed-out screen, shown before the link lands (iOS asks "Open in Revisely?", on a slow simulator late). */
export function onSignInBChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
