// E2E builds only: the beginner path (PATH-1, BEGIN-*), which is Revisely Dev's until it ships. 25-beginner-picker.yaml
// turns it on to shoot setup's "Which surahs do you know?" and the classic picker it opens (BEGIN-1, BEGIN-9), light and
// dark. It ends at setup's next question: a beginner's Home is drawn with Home's ring, which E2E builds keep off unless
// e2e/home-ring turns it on (27-learn-new-surahs).
//
//   revisely://e2e/beginner-path?on=1

let on = false;
const listeners = new Set<() => void>();

export function handleBeginnerPathLink(url: string): boolean {
  const m = /^[a-z-]+:\/\/e2e\/beginner-path\?on=([01])/.exec(url);
  if (!m) return false;
  on = m[1] === '1';
  // eslint-disable-next-line no-console
  console.log(`[e2e] beginner-path ${on ? 'on' : 'off'}`);
  listeners.forEach((l) => l());
  return true;
}

export function e2eBeginnerPathOn(): boolean {
  return on;
}

/** Setup's first question, shown before the link lands (iOS asks "Open in Revisely?", on a slow simulator late). */
export function onBeginnerPathChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
